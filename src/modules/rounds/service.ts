import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { getRoundContactEmail } from "@/modules/access/service";
import {
  deliverableRoundEmailsWhere,
  deliverEmail,
  enqueueRoundEmails,
  ROUND_EMAIL_TYPES,
} from "@/modules/email/service";
import type { RoundEmailPayload } from "@/modules/email/templates";
import { isAutoReminderDue, nextAutoReminder } from "./auto-reminders";
import { toDateInputValue, type RoundInput } from "./schemas";
import { effectiveRoundStatus, responseStatus, roundLabel, type ResponseStatus } from "./status";

// Toda função exige schoolId, que vem de requireManager() e nunca do navegador.

const CURRENT_INSTRUMENT_KEY = "tpack-xs-v1";
const EMAIL_BATCH_SIZE = 5;
const REMINDER_INTERVAL_MS = 60 * 60 * 1000;
const TRANSACTION_OPTIONS = { timeout: 30_000 };

function roundNotFound() {
  return new AppError("ROUND_NOT_FOUND", "Rodada não encontrada.");
}

function invitationNotFound() {
  return new AppError("INVITATION_NOT_FOUND", "Convite não encontrado.");
}

function roundNotOpen() {
  return new AppError("ROUND_NOT_OPEN", "Esta rodada está encerrada. Prorrogue o prazo primeiro.");
}

async function emailContext(
  tx: Prisma.TransactionClient,
  round: {
    schoolId: string;
    closesAt: Date;
    inviteMessage: string | null;
    createdById: string | null;
  },
  actorUserId: string | null,
): Promise<RoundEmailPayload> {
  const [school, replyTo] = await Promise.all([
    tx.school.findUniqueOrThrow({ where: { id: round.schoolId }, select: { name: true } }),
    // Sem ninguém clicando, como no lembrete automático, responde quem criou a rodada.
    getRoundContactEmail(tx, round.schoolId, actorUserId ?? round.createdById),
  ]);
  return {
    schoolName: school.name,
    closesAt: round.closesAt.toISOString(),
    message: round.inviteMessage,
    replyTo,
  };
}

/** Considera só professores ativos da própria escola, ignorando qualquer outro identificador. */
async function activeTeacherIds(
  tx: Prisma.TransactionClient,
  schoolId: string,
  teacherIds: string[],
) {
  const teachers = await tx.teacher.findMany({
    where: { id: { in: teacherIds }, schoolId, archivedAt: null },
    select: { id: true },
  });
  return teachers.map((teacher) => teacher.id);
}

export async function saveDraftRound(
  schoolId: string,
  actorUserId: string,
  input: RoundInput,
  roundId?: string,
) {
  return db.$transaction(async (tx) => {
    const fields = {
      title: input.title,
      closesAt: input.closesAt,
      inviteMessage: input.inviteMessage,
      autoReminders: input.autoReminders,
    };

    let id = roundId;
    if (id) {
      const { count } = await tx.round.updateMany({
        where: { id, schoolId, status: "DRAFT" },
        data: fields,
      });
      if (count === 0) throw roundNotFound();
      await tx.invitation.deleteMany({ where: { roundId: id, schoolId } });
    } else {
      const instrument = await tx.instrument.findUniqueOrThrow({
        where: { key: CURRENT_INSTRUMENT_KEY },
        select: { id: true },
      });
      const round = await tx.round.create({
        data: { ...fields, schoolId, instrumentId: instrument.id, createdById: actorUserId },
        select: { id: true },
      });
      id = round.id;
    }

    const teacherIds = await activeTeacherIds(tx, schoolId, input.teacherIds);
    await tx.invitation.createMany({
      data: teacherIds.map((teacherId) => ({ roundId: id, schoolId, teacherId })),
    });
    return id;
  }, TRANSACTION_OPTIONS);
}

export async function deleteDraftRound(schoolId: string, roundId: string) {
  const { count } = await db.round.deleteMany({
    where: { id: roundId, schoolId, status: "DRAFT" },
  });
  if (count === 0) throw roundNotFound();
}

/** Abre a rodada e coloca os convites na fila, em uma só transação. O envio vem depois, em lotes. */
export async function openRound(schoolId: string, actorUserId: string, roundId: string) {
  await db.$transaction(async (tx) => {
    const round = await tx.round.findFirst({ where: { id: roundId, schoolId, status: "DRAFT" } });
    if (!round) throw roundNotFound();
    if (round.closesAt <= new Date()) {
      throw new AppError("ROUND_DEADLINE_PAST", "Escolha uma data de encerramento futura.");
    }

    // Quem foi arquivado depois de escolhido no rascunho não recebe o convite.
    await tx.invitation.deleteMany({
      where: { roundId, schoolId, teacher: { archivedAt: { not: null } } },
    });
    const invitations = await tx.invitation.findMany({
      where: { roundId, schoolId },
      select: { id: true, teacher: { select: { email: true } } },
    });
    if (invitations.length === 0) {
      throw new AppError("ROUND_WITHOUT_TEACHERS", "Escolha pelo menos um professor.");
    }

    const { lastRoundNumber } = await tx.school.update({
      where: { id: schoolId },
      data: { lastRoundNumber: { increment: 1 } },
      select: { lastRoundNumber: true },
    });
    const { count } = await tx.round.updateMany({
      where: { id: roundId, schoolId, status: "DRAFT" },
      data: { status: "OPEN", number: lastRoundNumber, openedAt: new Date() },
    });
    if (count === 0) throw roundNotFound();

    await snapshotAndQueueInvitations(
      tx,
      schoolId,
      roundId,
      invitations.map(({ id }) => id),
    );
    await enqueueRoundEmails(
      tx,
      "ROUND_INVITATION",
      schoolId,
      await emailContext(tx, round, actorUserId),
      invitations.map(({ id, teacher }) => ({ invitationId: id, email: String(teacher?.email) })),
    );
    await tx.auditLog.create({
      data: {
        action: "ROUND_OPENED",
        actorUserId,
        schoolId,
        metadata: { roundId, invitations: invitations.length },
      },
    });
  }, TRANSACTION_OPTIONS);
}

/** Guarda área e etapa do momento do envio, para o relatório não mudar com edições futuras. */
async function snapshotAndQueueInvitations(
  tx: Prisma.TransactionClient,
  schoolId: string,
  roundId: string,
  invitationIds: string[],
) {
  await tx.$executeRaw`
    UPDATE "Invitation" AS invitation
    SET "area" = teacher."area", "stage" = teacher."stage"
    FROM "Teacher" AS teacher
    WHERE invitation."teacherId" = teacher."id"
      AND invitation."roundId" = ${roundId}
      AND invitation."schoolId" = ${schoolId}
  `;
  await tx.invitation.updateMany({
    where: { id: { in: invitationIds }, schoolId },
    data: { deliveryStatus: "PENDING" },
  });
}

/** Envia um lote curto, para respeitar o tempo máximo das funções da Vercel. */
export async function processRoundEmails(schoolId: string, roundId: string) {
  const where = deliverableRoundEmailsWhere(schoolId, roundId);

  const batch = await db.emailOutbox.findMany({
    where,
    orderBy: { createdAt: "asc" },
    take: EMAIL_BATCH_SIZE,
    select: { id: true },
  });
  // Um de cada vez, porque o Gmail limita conexões simultâneas.
  for (const { id } of batch) await deliverEmail(id);

  const [remaining, failed] = await Promise.all([
    db.emailOutbox.count({ where }),
    db.invitation.count({
      where: { roundId, schoolId, cancelledAt: null, deliveryStatus: "FAILED" },
    }),
  ]);
  return { processed: batch.length, remaining, failed };
}

export async function closeRound(schoolId: string, actorUserId: string, roundId: string) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.round.updateMany({
      where: { id: roundId, schoolId, status: "OPEN" },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    if (count === 0) throw roundNotFound();
    await tx.auditLog.create({
      data: { action: "ROUND_CLOSED", actorUserId, schoolId, metadata: { roundId } },
    });
  });
}

/** Prorroga o prazo. Também reabre uma rodada encerrada, à mão ou porque o prazo passou. */
export async function extendRound(
  schoolId: string,
  actorUserId: string,
  roundId: string,
  closesAt: Date,
) {
  await db.$transaction(async (tx) => {
    const { count } = await tx.round.updateMany({
      where: { id: roundId, schoolId, status: { in: ["OPEN", "CLOSED"] } },
      data: { status: "OPEN", closesAt, closedAt: null },
    });
    if (count === 0) throw roundNotFound();
    await tx.auditLog.create({
      data: { action: "ROUND_EXTENDED", actorUserId, schoolId, metadata: { roundId } },
    });
  });
}

async function requireOpenRound(tx: Prisma.TransactionClient, schoolId: string, roundId: string) {
  const round = await tx.round.findFirst({ where: { id: roundId, schoolId } });
  if (!round) throw roundNotFound();
  if (effectiveRoundStatus(round) !== "OPEN") throw roundNotOpen();
  return round;
}

/** Adiciona professores a uma rodada aberta. Quem teve o convite cancelado recebe um novo link. */
export async function addTeachersToRound(
  schoolId: string,
  actorUserId: string,
  roundId: string,
  teacherIds: string[],
) {
  return db.$transaction(async (tx) => {
    const round = await requireOpenRound(tx, schoolId, roundId);
    const allowedIds = await activeTeacherIds(tx, schoolId, teacherIds);

    const existing = await tx.invitation.findMany({
      where: { roundId, schoolId, teacherId: { in: allowedIds } },
      select: { teacherId: true, cancelledAt: true },
    });
    const existingIds = new Set(existing.map((invitation) => invitation.teacherId));
    const cancelledIds = existing.flatMap((invitation) =>
      invitation.cancelledAt && invitation.teacherId ? [invitation.teacherId] : [],
    );

    await tx.invitation.createMany({
      data: allowedIds
        .filter((teacherId) => !existingIds.has(teacherId))
        .map((teacherId) => ({ roundId, schoolId, teacherId })),
    });
    await tx.invitation.updateMany({
      where: { roundId, schoolId, teacherId: { in: cancelledIds } },
      data: { cancelledAt: null, tokenVersion: { increment: 1 } },
    });

    const newOrRestored = allowedIds.filter(
      (teacherId) => !existingIds.has(teacherId) || cancelledIds.includes(teacherId),
    );
    const invitations = await tx.invitation.findMany({
      where: { roundId, schoolId, teacherId: { in: newOrRestored } },
      select: { id: true, teacher: { select: { email: true } } },
    });

    await snapshotAndQueueInvitations(
      tx,
      schoolId,
      roundId,
      invitations.map(({ id }) => id),
    );
    await enqueueRoundEmails(
      tx,
      "ROUND_INVITATION",
      schoolId,
      await emailContext(tx, round, actorUserId),
      invitations.map(({ id, teacher }) => ({ invitationId: id, email: String(teacher?.email) })),
    );
    await tx.auditLog.create({
      data: {
        action: "ROUND_TEACHERS_ADDED",
        actorUserId,
        schoolId,
        metadata: { roundId, invitations: invitations.length },
      },
    });
    return invitations.length;
  }, TRANSACTION_OPTIONS);
}

export async function cancelInvitation(
  schoolId: string,
  actorUserId: string,
  invitationId: string,
) {
  await db.$transaction(async (tx) => {
    const invitation = await tx.invitation.findFirst({
      where: { id: invitationId, schoolId, cancelledAt: null },
      include: { submissions: { select: { status: true } } },
    });
    if (!invitation) throw invitationNotFound();
    if (invitation.submissions.some((submission) => submission.status === "SUBMITTED")) {
      throw new AppError(
        "INVITATION_ANSWERED",
        "Este professor já respondeu, e respostas enviadas não são removidas.",
      );
    }

    await tx.invitation.update({
      where: { id: invitationId },
      data: { cancelledAt: new Date() },
    });
    await tx.emailOutbox.deleteMany({
      where: {
        invitationId,
        type: { in: ROUND_EMAIL_TYPES },
        status: { in: ["PENDING", "FAILED"] },
      },
    });
    await tx.auditLog.create({
      data: {
        action: "INVITATION_CANCELLED",
        actorUserId,
        schoolId,
        metadata: { roundId: invitation.roundId, invitationId },
      },
    });
  });
}

/**
 * Gera um novo link e invalida o anterior. O progresso é preservado. Para quem já respondeu, pede
 * uma nova resposta: a anterior continua valendo até a nova ser enviada.
 */
export async function resendInvitation(
  schoolId: string,
  actorUserId: string,
  invitationId: string,
) {
  const emailId = await db.$transaction(async (tx) => {
    const invitation = await tx.invitation.findFirst({
      where: { id: invitationId, schoolId, cancelledAt: null, teacherId: { not: null } },
      include: {
        teacher: { select: { email: true, archivedAt: true } },
        submissions: { select: { status: true } },
      },
    });
    if (!invitation?.teacher) throw invitationNotFound();
    if (invitation.teacher.archivedAt) {
      throw new AppError("TEACHER_ARCHIVED", "Restaure o professor antes de reenviar o convite.");
    }

    const round = await requireOpenRound(tx, schoolId, invitation.roundId);
    const wasAnswered = invitation.submissions.some(
      (submission) => submission.status === "SUBMITTED",
    );

    await tx.emailOutbox.deleteMany({
      where: {
        invitationId,
        type: { in: ROUND_EMAIL_TYPES },
        status: { in: ["PENDING", "FAILED"] },
      },
    });
    await tx.invitation.update({
      where: { id: invitationId },
      data: {
        tokenVersion: { increment: 1 },
        deliveryStatus: "PENDING",
        ...(wasAnswered && { reopenedAt: new Date() }),
      },
    });
    await tx.auditLog.create({
      data: {
        action: wasAnswered ? "INVITATION_REOPENED" : "INVITATION_RESENT",
        actorUserId,
        schoolId,
        metadata: { roundId: round.id, invitationId },
      },
    });

    const payload = await emailContext(tx, round, actorUserId);
    const { id } = await tx.emailOutbox.create({
      data: {
        type: "ROUND_INVITATION",
        schoolId,
        invitationId,
        recipient: invitation.teacher.email,
        payload: { ...payload },
      },
      select: { id: true },
    });
    return id;
  });

  await deliverEmail(emailId);

  const { deliveryStatus } = await db.invitation.findUniqueOrThrow({
    where: { id: invitationId },
    select: { deliveryStatus: true },
  });
  return { delivered: deliveryStatus === "SENT" };
}

/** Lembra só quem ainda não respondeu. O link continua o mesmo, porque a versão não muda. */
export async function remindPendingTeachers(
  schoolId: string,
  actorUserId: string,
  roundId: string,
) {
  return db.$transaction(async (tx) => {
    const round = await requireOpenRound(tx, schoolId, roundId);

    if (
      round.lastReminderAt &&
      Date.now() - round.lastReminderAt.getTime() < REMINDER_INTERVAL_MS
    ) {
      throw new AppError(
        "REMINDER_TOO_SOON",
        "Um lembrete foi enviado há menos de uma hora. Aguarde para enviar outro.",
      );
    }

    const pending = await findPendingInvitations(tx, { roundId, schoolId });
    if (pending.length === 0) {
      throw new AppError("NOTHING_TO_REMIND", "Todos os professores já responderam.");
    }

    await tx.round.update({ where: { id: roundId }, data: { lastReminderAt: new Date() } });
    await enqueueReminders(tx, round, pending, actorUserId);
    return pending.length;
  }, TRANSACTION_OPTIONS);
}

/**
 * Lembrete da tarefa diária. Só vai para quem recebeu o convite antes de hoje, e uma rodada em que
 * todos responderam não conta como lembrada.
 */
export async function remindAutomatically(schoolId: string, roundId: string, now: Date) {
  return db.$transaction(async (tx) => {
    const round = await requireOpenRound(tx, schoolId, roundId);
    // Outra execução, ou alguém da gestão, pode ter lembrado desde que a tarefa listou as rodadas.
    if (!isAutoReminderDue(round, now)) return 0;

    const pending = await findPendingInvitations(tx, {
      roundId,
      schoolId,
      deliveryStatus: "SENT",
      lastSentAt: { lt: new Date(`${toDateInputValue(now)}T00:00:00-03:00`) },
      emails: { none: { type: "ROUND_REMINDER", status: { in: ["PENDING", "SENDING"] } } },
    });
    if (pending.length === 0) return 0;

    // Só uma execução passa, mesmo que a Vercel dispare a tarefa duas vezes ao mesmo tempo.
    const { count } = await tx.round.updateMany({
      where: { id: roundId, schoolId, autoReminders: true, lastReminderAt: round.lastReminderAt },
      data: { lastReminderAt: now },
    });
    if (count === 0) return 0;

    await enqueueReminders(tx, round, pending, null);
    return pending.length;
  }, TRANSACTION_OPTIONS);
}

async function findPendingInvitations(
  tx: Prisma.TransactionClient,
  where: Prisma.InvitationWhereInput & { roundId: string; schoolId: string },
) {
  const candidates = await tx.invitation.findMany({
    where: { ...where, cancelledAt: null, teacher: { archivedAt: null } },
    select: {
      id: true,
      cancelledAt: true,
      reopenedAt: true,
      teacher: { select: { email: true } },
      submissions: { select: { status: true } },
    },
  });
  return candidates.filter((invitation) => responseStatus(invitation) !== "SUBMITTED");
}

/** Sem actorUserId, o registro fica como lembrete automático. */
async function enqueueReminders(
  tx: Prisma.TransactionClient,
  round: Prisma.RoundGetPayload<object>,
  pending: Awaited<ReturnType<typeof findPendingInvitations>>,
  actorUserId: string | null,
) {
  await enqueueRoundEmails(
    tx,
    "ROUND_REMINDER",
    round.schoolId,
    await emailContext(tx, round, actorUserId),
    pending.map(({ id, teacher }) => ({ invitationId: id, email: String(teacher?.email) })),
  );
  await tx.auditLog.create({
    data: {
      action: "ROUND_REMINDER_SENT",
      actorUserId,
      schoolId: round.schoolId,
      metadata: {
        roundId: round.id,
        invitations: pending.length,
        ...(!actorUserId && { automatic: true }),
      },
    },
  });
}

export async function setAutoReminders(
  schoolId: string,
  actorUserId: string,
  roundId: string,
  isEnabled: boolean,
) {
  await db.$transaction(async (tx) => {
    await requireOpenRound(tx, schoolId, roundId);
    await tx.round.update({ where: { id: roundId }, data: { autoReminders: isEnabled } });
    await tx.auditLog.create({
      data: {
        action: isEnabled ? "ROUND_AUTO_REMINDERS_ON" : "ROUND_AUTO_REMINDERS_OFF",
        actorUserId,
        schoolId,
        metadata: { roundId },
      },
    });
  });
}

function summarize(invitations: { cancelledAt: Date | null; submissions: { status: string }[] }[]) {
  const active = invitations.filter((invitation) => !invitation.cancelledAt);
  const answered = active.filter((invitation) =>
    invitation.submissions.some((submission) => submission.status === "SUBMITTED"),
  ).length;
  return {
    invited: active.length,
    answered,
    responseRate: active.length ? Math.round((answered / active.length) * 100) : 0,
  };
}

export async function listRounds(schoolId: string) {
  const rounds = await db.round.findMany({
    where: { schoolId },
    orderBy: [{ createdAt: "desc" }],
    include: {
      invitations: {
        select: { cancelledAt: true, submissions: { select: { status: true } } },
      },
    },
  });

  return rounds.map(({ invitations, ...round }) => ({
    ...round,
    effectiveStatus: effectiveRoundStatus(round),
    ...summarize(invitations),
  }));
}

export interface InvitationRow {
  id: string;
  teacherId: string | null;
  teacherName: string;
  teacherEmail: string | null;
  isTeacherArchived: boolean;
  response: ResponseStatus;
  deliveryStatus: string;
  lastSentAt: Date | null;
  lastReminderAt: Date | null;
  submittedAt: Date | null;
}

export async function getRoundDetail(schoolId: string, roundId: string) {
  const round = await db.round.findFirst({
    where: { id: roundId, schoolId },
    include: {
      invitations: {
        include: {
          teacher: { select: { name: true, email: true, archivedAt: true } },
          submissions: { select: { status: true, submittedAt: true } },
        },
      },
    },
  });
  if (!round) return null;

  const rows: InvitationRow[] = round.invitations
    .map((invitation) => ({
      id: invitation.id,
      teacherId: invitation.teacherId,
      teacherName: invitation.teacher?.name ?? "Professor excluído",
      teacherEmail: invitation.teacher?.email ?? null,
      isTeacherArchived: Boolean(invitation.teacher?.archivedAt),
      response: responseStatus(invitation),
      deliveryStatus: invitation.deliveryStatus,
      lastSentAt: invitation.lastSentAt,
      lastReminderAt: invitation.lastReminderAt,
      submittedAt:
        invitation.submissions.find((submission) => submission.status === "SUBMITTED")
          ?.submittedAt ?? null,
    }))
    .sort((a, b) => a.teacherName.localeCompare(b.teacherName, "pt-BR"));

  const pendingEmails = await db.emailOutbox.count({
    where: deliverableRoundEmailsWhere(schoolId, roundId),
  });

  return {
    id: round.id,
    number: round.number,
    title: round.title,
    status: round.status,
    effectiveStatus: effectiveRoundStatus(round),
    closesAt: round.closesAt,
    openedAt: round.openedAt,
    inviteMessage: round.inviteMessage,
    lastReminderAt: round.lastReminderAt,
    autoReminders: round.autoReminders,
    nextAutoReminderAt: round.autoReminders ? nextAutoReminder(round) : null,
    pendingEmails,
    invitations: rows,
    ...summarize(round.invitations),
  };
}

export async function listTeachersForRound(schoolId: string) {
  return db.teacher.findMany({
    where: { schoolId, archivedAt: null },
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true, email: true, area: true, stage: true },
  });
}

/** O que uma rodada nova aproveita de outra já enviada. Nada é gravado até salvar ou enviar. */
export async function getRoundToRepeat(schoolId: string, roundId: string) {
  const round = await db.round.findFirst({
    where: { id: roundId, schoolId, status: { not: "DRAFT" } },
    select: {
      number: true,
      title: true,
      inviteMessage: true,
      autoReminders: true,
      invitations: {
        where: { cancelledAt: null },
        select: { teacher: { select: { id: true, archivedAt: true } } },
      },
    },
  });
  if (!round) return null;

  const teacherIds = round.invitations.flatMap(({ teacher }) =>
    teacher && !teacher.archivedAt ? [teacher.id] : [],
  );
  return {
    label: roundLabel(round),
    inviteMessage: round.inviteMessage,
    autoReminders: round.autoReminders,
    teacherIds,
    unavailableCount: round.invitations.length - teacherIds.length,
  };
}
