import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { AppError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { deliverInBackground, enqueueEmail } from "@/modules/email/service";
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

/**
 * Cria a escola pendente, o gestor e o aviso aos administradores em uma só transação. O resultado
 * é o mesmo para e-mail novo ou já cadastrado, para o cadastro não revelar quem tem conta.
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
    const emailIds = await db.$transaction(async (tx) => {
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

      const admins = await tx.user.findMany({
        where: { isPlatformAdmin: true },
        select: { email: true },
      });
      return Promise.all(
        admins.map((admin) =>
          enqueueEmail(tx, {
            type: "NEW_SCHOOL_REQUEST",
            recipient: admin.email,
            payload: {
              schoolName: input.schoolName,
              managerName: input.name,
              managerEmail: input.email,
              reviewUrl: `${env.APP_URL}/admin`,
            },
          }),
        ),
      );
    });
    deliverInBackground(emailIds);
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

function toReviewItem(school: {
  id: string;
  name: string;
  status: string;
  createdAt: Date;
  reviewedAt: Date | null;
  members: { user: { name: string; email: string } }[];
}) {
  const manager = school.members[0]?.user;
  return {
    id: school.id,
    name: school.name,
    status: school.status,
    createdAt: school.createdAt,
    reviewedAt: school.reviewedAt,
    managerName: manager?.name ?? "",
    managerEmail: manager?.email ?? "",
  };
}

export async function listSchoolsForReview() {
  const include = {
    members: { select: { user: { select: { name: true, email: true } } }, take: 1 },
  } as const;

  const [pending, reviewed] = await Promise.all([
    db.school.findMany({
      where: { status: "PENDING" },
      orderBy: { createdAt: "asc" },
      include,
    }),
    db.school.findMany({
      where: { status: { not: "PENDING" } },
      // No Postgres, datas vazias viriam primeiro e tirariam as decisões recentes da lista.
      orderBy: { reviewedAt: { sort: "desc", nulls: "last" } },
      take: REVIEW_HISTORY_SIZE,
      include,
    }),
  ]);

  return { pending: pending.map(toReviewItem), reviewed: reviewed.map(toReviewItem) };
}

async function applyReview(
  schoolId: string,
  reviewerId: string,
  decision: "APPROVED" | "REJECTED",
) {
  // Só uma decisão vence, mesmo com duas abas abertas. Recusar não desfaz uma aprovação.
  const allowedFrom = decision === "APPROVED" ? ["PENDING", "REJECTED"] : ["PENDING"];

  const emailIds = await db.$transaction(async (tx) => {
    const { count } = await tx.school.updateMany({
      where: {
        id: schoolId,
        status: { in: allowedFrom as ("PENDING" | "REJECTED")[] },
      },
      data: { status: decision, reviewedAt: new Date(), reviewedById: reviewerId },
    });
    if (count === 0) {
      throw new AppError("SCHOOL_NOT_REVIEWABLE", "Esta solicitação já foi analisada.");
    }

    const school = await tx.school.findUniqueOrThrow({
      where: { id: schoolId },
      select: { name: true, members: { select: { user: { select: { email: true } } } } },
    });
    await tx.auditLog.create({
      data: {
        action: decision === "APPROVED" ? "SCHOOL_APPROVED" : "SCHOOL_REJECTED",
        actorUserId: reviewerId,
        schoolId,
      },
    });

    return Promise.all(
      school.members.map(({ user }) =>
        enqueueEmail(
          tx,
          decision === "APPROVED"
            ? {
                type: "SCHOOL_APPROVED",
                recipient: user.email,
                schoolId,
                payload: { schoolName: school.name, loginUrl: `${env.APP_URL}/entrar` },
              }
            : {
                type: "SCHOOL_REJECTED",
                recipient: user.email,
                schoolId,
                payload: { schoolName: school.name },
              },
        ),
      ),
    );
  });

  deliverInBackground(emailIds);
}

export function approveSchool(schoolId: string, reviewerId: string) {
  return applyReview(schoolId, reviewerId, "APPROVED");
}

export function rejectSchool(schoolId: string, reviewerId: string) {
  return applyReview(schoolId, reviewerId, "REJECTED");
}
