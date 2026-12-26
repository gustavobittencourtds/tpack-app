import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Prisma, type SchoolStatus } from "@/generated/prisma/client";
import { auth } from "@/lib/auth/auth";
import { runInBackground } from "@/lib/background";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError, errorSummary } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { deliverInBackground, enqueueEmail } from "@/modules/email/service";
import type { OutboxEmail } from "@/modules/email/templates";
import type { RegisterSchoolInput } from "./schemas";

const REVIEW_HISTORY_SIZE = 20;

function isUniqueViolation(error: unknown) {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/** Limitado por e-mail, para o cadastro não servir para encher a caixa de entrada de alguém. */
async function notifyExistingAccount(email: string) {
  const allowed = await consumeRateLimit(`register-notice:${email}`, {
    max: 2,
    windowSeconds: 60 * 60,
  });
  if (!allowed) return;

  const id = await enqueueEmail(db, {
    type: "ACCOUNT_ALREADY_EXISTS",
    recipient: email,
    payload: {
      loginUrl: `${env.APP_URL}/entrar`,
      resetUrl: `${env.APP_URL}/esqueci-a-senha`,
    },
  });
  deliverInBackground([id]);
}

function requestEmailConfirmation(email: string) {
  runInBackground(
    auth.api
      .sendVerificationEmail({ body: { email } })
      .catch((error: unknown) =>
        console.error("Falha ao pedir a confirmação do e-mail", errorSummary(error)),
      ),
  );
}

/**
 * Cria a escola pendente e o gestor em uma só transação. Os administradores só são avisados quando o
 * gestor confirma o e-mail. O resultado é o mesmo para e-mail novo ou já cadastrado, para o
 * cadastro não revelar quem tem conta.
 */
export async function registerSchool(input: RegisterSchoolInput) {
  // Calculado antes da busca, para o tempo de resposta também não revelar.
  const passwordHash = await hashPassword(input.password);

  const existing = await db.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });
  if (existing) {
    await notifyExistingAccount(input.email);
    return;
  }

  try {
    await db.$transaction(async (tx) => {
      const userId = randomUUID();
      await tx.user.create({ data: { id: userId, name: input.name, email: input.email } });
      await tx.account.create({
        data: {
          id: randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: passwordHash,
        },
      });
      const school = await tx.school.create({
        data: { name: input.schoolName, members: { create: { userId } } },
      });
      await tx.auditLog.create({
        data: { action: "SCHOOL_REQUESTED", actorUserId: userId, schoolId: school.id },
      });
    });
    requestEmailConfirmation(input.email);
  } catch (error) {
    // Dois cadastros simultâneos com o mesmo e-mail.
    if (!isUniqueViolation(error)) throw error;
    await notifyExistingAccount(input.email);
  }
}

/**
 * O administrador também pode aplicar o questionário. A escola dele não passa por análise, porque
 * seria ele mesmo quem a aprovaria.
 */
export async function createAdminSchool(adminId: string, schoolName: string) {
  try {
    return await db.$transaction(async (tx) => {
      const admin = await tx.user.findUnique({
        where: { id: adminId },
        select: { isPlatformAdmin: true },
      });
      if (!admin?.isPlatformAdmin) {
        throw new AppError("NOT_PLATFORM_ADMIN", "Só o administrador pode criar uma escola assim.");
      }

      const school = await tx.school.create({
        data: {
          name: schoolName,
          status: "APPROVED",
          reviewedAt: new Date(),
          reviewedById: adminId,
          members: { create: { userId: adminId } },
        },
      });
      await tx.auditLog.create({
        data: { action: "SCHOOL_CREATED_BY_ADMIN", actorUserId: adminId, schoolId: school.id },
      });
      return school.id;
    });
  } catch (error) {
    // Cada conta tem uma só escola.
    if (isUniqueViolation(error)) {
      throw new AppError("ALREADY_HAS_SCHOOL", "Sua conta já tem uma escola.");
    }
    throw error;
  }
}

export async function renameSchool(schoolId: string, name: string) {
  await db.school.update({ where: { id: schoolId }, data: { name } });
}

type SchoolForReview = Prisma.SchoolGetPayload<{ include: typeof reviewInclude }>;

const reviewInclude = {
  members: {
    select: {
      user: { select: { name: true, email: true, emailVerified: true, isPlatformAdmin: true } },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  },
} as const satisfies Prisma.SchoolInclude;

function toReviewItem(school: SchoolForReview) {
  const users = school.members.map(({ user }) => user);
  return {
    id: school.id,
    name: school.name,
    status: school.status,
    createdAt: school.createdAt,
    reviewedAt: school.reviewedAt,
    /** Do mais antigo na gestão para o mais novo. Uma escola em análise tem só quem a cadastrou. */
    managers: users.map(({ name, email }) => ({ name, email })),
    isEmailConfirmed: users.length > 0 && users.every((user) => user.emailVerified),
    isAdminSchool: users.some((user) => user.isPlatformAdmin),
  };
}

export type ReviewItem = ReturnType<typeof toReviewItem>;

export async function listSchoolsForReview(search = "") {
  const contains = { contains: search, mode: "insensitive" } as const;

  const [pending, reviewed] = await Promise.all([
    db.school.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      include: reviewInclude,
    }),
    db.school.findMany({
      where: {
        status: { not: "PENDING" },
        ...(search && {
          OR: [
            { name: contains },
            { members: { some: { user: { OR: [{ name: contains }, { email: contains }] } } } },
          ],
        }),
      },
      // No Postgres, datas vazias viriam primeiro e tirariam as decisões recentes da lista.
      orderBy: { reviewedAt: { sort: "desc", nulls: "last" } },
      take: REVIEW_HISTORY_SIZE,
      include: reviewInclude,
    }),
  ]);

  return { pending: pending.map(toReviewItem), reviewed: reviewed.map(toReviewItem) };
}

type Decision = "APPROVE" | "REJECT" | "SUSPEND" | "REACTIVATE";

interface DecisionRule {
  /** Só uma decisão vence, mesmo com duas abas abertas. Recusar não desfaz uma aprovação. */
  from: SchoolStatus[];
  to: SchoolStatus;
  action: string;
  email: (schoolName: string) => OutboxEmail;
}

const loginUrl = `${env.APP_URL}/entrar`;

const DECISIONS: Record<Decision, DecisionRule> = {
  APPROVE: {
    from: ["PENDING", "REJECTED"],
    to: "APPROVED",
    action: "SCHOOL_APPROVED",
    email: (schoolName) => ({ type: "SCHOOL_APPROVED", payload: { schoolName, loginUrl } }),
  },
  REJECT: {
    from: ["PENDING"],
    to: "REJECTED",
    action: "SCHOOL_REJECTED",
    email: (schoolName) => ({ type: "SCHOOL_REJECTED", payload: { schoolName } }),
  },
  SUSPEND: {
    from: ["APPROVED"],
    to: "SUSPENDED",
    action: "SCHOOL_SUSPENDED",
    email: (schoolName) => ({ type: "SCHOOL_SUSPENDED", payload: { schoolName } }),
  },
  REACTIVATE: {
    from: ["SUSPENDED"],
    to: "APPROVED",
    action: "SCHOOL_REACTIVATED",
    email: (schoolName) => ({ type: "SCHOOL_REACTIVATED", payload: { schoolName, loginUrl } }),
  },
};

async function applyDecision(schoolId: string, reviewerId: string, decision: Decision) {
  const { from, to, action, email } = DECISIONS[decision];

  const emailIds = await db.$transaction(async (tx) => {
    const { count } = await tx.school.updateMany({
      where: { id: schoolId, status: { in: from } },
      data: { status: to, reviewedAt: new Date(), reviewedById: reviewerId },
    });
    if (count === 0) {
      throw new AppError("SCHOOL_NOT_REVIEWABLE", "A situação desta escola já mudou.");
    }

    const school = await tx.school.findUniqueOrThrow({
      where: { id: schoolId },
      select: {
        name: true,
        members: {
          select: {
            user: { select: { email: true, emailVerified: true, isPlatformAdmin: true } },
          },
        },
      },
    });
    const users = school.members.map(({ user }) => user);

    // Os erros abaixo desfazem a transação, inclusive a mudança acima.
    if (decision === "APPROVE" && users.some((user) => !user.emailVerified)) {
      throw new AppError("EMAIL_NOT_CONFIRMED", "O gestor ainda não confirmou o e-mail.");
    }
    if (decision === "SUSPEND" && users.some((user) => user.isPlatformAdmin)) {
      throw new AppError("ADMIN_SCHOOL", "A escola de um administrador não pode ser suspensa.");
    }

    await tx.auditLog.create({ data: { action, actorUserId: reviewerId, schoolId } });

    // Sem a confirmação, o endereço pode ser de outra pessoa, que não pediu nada.
    return Promise.all(
      users
        .filter((user) => user.emailVerified)
        .map((user) =>
          enqueueEmail(tx, { ...email(school.name), recipient: user.email, schoolId }),
        ),
    );
  });

  deliverInBackground(emailIds);
}

export function approveSchool(schoolId: string, reviewerId: string) {
  return applyDecision(schoolId, reviewerId, "APPROVE");
}

export function rejectSchool(schoolId: string, reviewerId: string) {
  return applyDecision(schoolId, reviewerId, "REJECT");
}

/** Bloqueia o gestor e os links do questionário, sem apagar nada. */
export function suspendSchool(schoolId: string, reviewerId: string) {
  return applyDecision(schoolId, reviewerId, "SUSPEND");
}

export function reactivateSchool(schoolId: string, reviewerId: string) {
  return applyDecision(schoolId, reviewerId, "REACTIVATE");
}
