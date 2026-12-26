import { randomUUID } from "node:crypto";
import { hashPassword } from "better-auth/crypto";
import { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { consumeRateLimit } from "@/lib/rate-limit";
import { deliverEmail, type ManagerInvitePayload } from "@/modules/email/service";
import type { NewManagerAccount } from "./schemas";
import { managerInviteMatches, parseManagerInviteToken } from "./token";

// Toda função da escola exige schoolId, que vem de requireManager() e nunca do navegador.

const INVITE_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
/** Pessoas na gestão e convites pendentes, somados. */
export const MAX_MANAGERS = 10;

const HOUR = 60 * 60;
const SCHOOL_RULE = { max: 20, windowSeconds: HOUR };
/** Protege a caixa de entrada de quem é convidado. */
const RECIPIENT_RULE = { max: 3, windowSeconds: HOUR };

function inviteNotFound() {
  return new AppError("INVITE_NOT_FOUND", "Este convite não existe mais.");
}

/**
 * Uma mudança na gestão por vez em cada escola. Sem isto, duas pessoas que se removessem ao mesmo
 * tempo deixariam a escola sem ninguém.
 */
async function lockSchool(tx: Prisma.TransactionClient, schoolId: string) {
  await tx.$queryRaw`SELECT "id" FROM "School" WHERE "id" = ${schoolId} FOR UPDATE`;
}

function pendingInviteEmails(inviteId: string) {
  return {
    type: "MANAGER_INVITATION",
    status: { in: ["PENDING", "FAILED"] },
    payload: { path: ["inviteId"], equals: inviteId },
  } satisfies Prisma.EmailOutboxWhereInput;
}

export async function listManagers(schoolId: string) {
  const [members, invites] = await Promise.all([
    db.schoolMember.findMany({
      where: { schoolId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { userId: true, createdAt: true, user: { select: { name: true, email: true } } },
    }),
    db.managerInvite.findMany({
      where: { schoolId },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, email: true, expiresAt: true },
    }),
  ]);

  const now = new Date();
  return {
    managers: members.map(({ userId, createdAt, user }) => ({ userId, createdAt, ...user })),
    invites: invites.map((invite) => ({ ...invite, isExpired: invite.expiresAt <= now })),
  };
}

/**
 * Convida, ou reenvia com um link novo. O resultado não diz se o e-mail já tem conta ou outra
 * escola: isso só aparece para quem abre o link.
 */
export async function inviteManager(schoolId: string, actorUserId: string, email: string) {
  const isAllowed =
    (await consumeRateLimit(`manager-invite:${schoolId}`, SCHOOL_RULE)) &&
    (await consumeRateLimit(`manager-invite-to:${email}`, RECIPIENT_RULE));
  if (!isAllowed) {
    throw new AppError("TOO_MANY_INVITES", "Muitos convites em pouco tempo. Tente mais tarde.");
  }

  const emailId = await db.$transaction(async (tx) => {
    await lockSchool(tx, schoolId);

    const isMember = await tx.schoolMember.count({ where: { schoolId, user: { email } } });
    if (isMember) throw new AppError("ALREADY_MANAGER", "Esta pessoa já está na gestão da escola.");

    const [members, otherInvites] = await Promise.all([
      tx.schoolMember.count({ where: { schoolId } }),
      tx.managerInvite.count({ where: { schoolId, email: { not: email } } }),
    ]);
    if (members + otherInvites >= MAX_MANAGERS) {
      throw new AppError(
        "TOO_MANY_MANAGERS",
        `A gestão pode ter até ${MAX_MANAGERS} pessoas, contando os convites. Cancele um convite ou remova alguém.`,
      );
    }

    const fields = {
      invitedById: actorUserId,
      expiresAt: new Date(Date.now() + INVITE_DURATION_MS),
    };
    const invite = await tx.managerInvite.upsert({
      where: { schoolId_email: { schoolId, email } },
      create: { ...fields, schoolId, email },
      update: fields,
      select: { id: true },
    });
    await tx.auditLog.create({
      data: {
        action: "MANAGER_INVITED",
        actorUserId,
        schoolId,
        metadata: { inviteId: invite.id },
      },
    });

    await tx.emailOutbox.deleteMany({ where: { schoolId, ...pendingInviteEmails(invite.id) } });
    const payload: ManagerInvitePayload = { inviteId: invite.id };
    const { id } = await tx.emailOutbox.create({
      data: { type: "MANAGER_INVITATION", schoolId, recipient: email, payload: { ...payload } },
      select: { id: true },
    });
    return id;
  });

  await deliverEmail(emailId);
  const row = await db.emailOutbox.findUnique({
    where: { id: emailId },
    select: { status: true },
  });
  return { delivered: row?.status === "SENT" };
}

export async function resendManagerInvite(schoolId: string, actorUserId: string, inviteId: string) {
  const invite = await db.managerInvite.findFirst({
    where: { id: inviteId, schoolId },
    select: { email: true },
  });
  if (!invite) throw inviteNotFound();
  return inviteManager(schoolId, actorUserId, invite.email);
}

export async function cancelManagerInvite(schoolId: string, actorUserId: string, inviteId: string) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.managerInvite.deleteMany({ where: { id: inviteId, schoolId } });
    if (count === 0) throw inviteNotFound();
    await tx.emailOutbox.deleteMany({ where: { schoolId, ...pendingInviteEmails(inviteId) } });
    await tx.auditLog.create({
      data: { action: "MANAGER_INVITE_CANCELLED", actorUserId, schoolId, metadata: { inviteId } },
    });
  });
}

/** Tira o acesso na hora. A conta continua existindo, sem escola, e nada da escola é apagado. */
export async function removeManager(schoolId: string, actorUserId: string, userId: string) {
  if (userId === actorUserId) {
    throw new AppError(
      "CANNOT_REMOVE_SELF",
      "Você não pode remover a si. Peça a outra pessoa da gestão.",
    );
  }

  await db.$transaction(async (tx) => {
    await lockSchool(tx, schoolId);

    // Quem pediu pode ter sido removido enquanto esperava a vez. Assim sempre sobra alguém.
    const isActorMember = await tx.schoolMember.count({ where: { schoolId, userId: actorUserId } });
    const { count } = isActorMember
      ? await tx.schoolMember.deleteMany({ where: { schoolId, userId } })
      : { count: 0 };
    if (count === 0) {
      throw new AppError("MANAGER_NOT_FOUND", "Esta pessoa não está mais na gestão da escola.");
    }

    await tx.auditLog.create({
      data: { action: "MANAGER_REMOVED", actorUserId, schoolId, metadata: { userId } },
    });
  });
}

export type ManagerInviteState =
  | { state: "invalid" }
  | { state: "expired" }
  | { state: "unavailable"; schoolName: string }
  | { state: "has-school"; schoolName: string }
  | {
      state: "available";
      inviteId: string;
      expiresAt: Date;
      email: string;
      schoolName: string;
      /** Null quando a pessoa ainda precisa criar a conta. */
      userId: string | null;
    };

/** Resolve o link recebido por e-mail, que prova que o endereço é de quem o abriu. */
export async function resolveManagerInvite(token: string): Promise<ManagerInviteState> {
  const parsed = parseManagerInviteToken(token);
  if (!parsed) return { state: "invalid" };

  const invite = await db.managerInvite.findUnique({
    where: { id: parsed.id },
    include: { school: { select: { name: true, status: true } } },
  });
  if (!invite || !managerInviteMatches(invite.id, invite.expiresAt, parsed.signature)) {
    return { state: "invalid" };
  }
  if (invite.expiresAt <= new Date()) return { state: "expired" };

  const schoolName = invite.school.name;
  if (invite.school.status !== "APPROVED") return { state: "unavailable", schoolName };

  const user = await db.user.findUnique({
    where: { email: invite.email },
    select: { id: true, membership: { select: { id: true } } },
  });
  if (user?.membership) return { state: "has-school", schoolName };

  return {
    state: "available",
    inviteId: invite.id,
    expiresAt: invite.expiresAt,
    email: invite.email,
    schoolName,
    userId: user?.id ?? null,
  };
}

const INVITE_UNAVAILABLE = "Este convite não vale mais. Peça outro à gestão da escola.";

/**
 * Aceita o convite. Sem conta, cria uma com o e-mail já confirmado. Com conta, só liga a pessoa à
 * escola: a senha e o e-mail dela não mudam por aqui.
 */
export async function acceptManagerInvite(token: string, account: NewManagerAccount | null) {
  const invite = await resolveManagerInvite(token);
  if (invite.state !== "available") throw new AppError("INVITE_UNAVAILABLE", INVITE_UNAVAILABLE);
  if (!invite.userId && !account) {
    throw new AppError("ACCOUNT_REQUIRED", "Informe o seu nome e crie uma senha.");
  }

  const passwordHash = !invite.userId && account ? await hashPassword(account.password) : null;

  try {
    await db.$transaction(async (tx) => {
      // Apagar é o que garante um só uso. Um convite reenviado, que muda a validade, ou cancelado
      // no meio não passa.
      const { schoolId } = await tx.managerInvite.delete({
        where: { id: invite.inviteId, expiresAt: invite.expiresAt },
        select: { schoolId: true },
      });

      const userId = invite.userId ?? randomUUID();
      if (!invite.userId && account) {
        await tx.user.create({
          data: { id: userId, name: account.name, email: invite.email, emailVerified: true },
        });
        await tx.account.create({
          data: {
            id: randomUUID(),
            accountId: userId,
            providerId: "credential",
            userId,
            password: passwordHash,
          },
        });
      }
      await tx.schoolMember.create({ data: { schoolId, userId } });
      await tx.auditLog.create({
        data: {
          action: "MANAGER_JOINED",
          actorUserId: userId,
          schoolId,
          metadata: { inviteId: invite.inviteId },
        },
      });
    });
  } catch (error) {
    // Aceito em outra aba, ou a pessoa ganhou uma conta ou escola neste meio-tempo.
    const isConflict =
      error instanceof Prisma.PrismaClientKnownRequestError &&
      ["P2002", "P2025"].includes(error.code);
    if (isConflict) throw new AppError("INVITE_UNAVAILABLE", INVITE_UNAVAILABLE);
    throw error;
  }
}
