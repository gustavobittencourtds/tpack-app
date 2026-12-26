import type { EmailType, Prisma } from "@/generated/prisma/client";
import { runInBackground } from "@/lib/background";
import { db } from "@/lib/db";
import { errorSummary } from "@/lib/errors";
import { invitationLink } from "@/modules/invitations/token";
import { managerInviteLink } from "@/modules/managers/token";
import { openRoundWhere, responseStatus } from "@/modules/rounds/status";
import { getEmailProvider } from "./provider";
import {
  renderOutboxEmail,
  formatScaleValue,
  renderManagerInviteEmail,
  renderPasswordResetEmail,
  renderRoundEmail,
  renderSurveyConfirmationEmail,
  type ConfirmationSection,
  type OutboxEmail,
  type RoundEmailPayload,
} from "./templates";

const MAX_ATTEMPTS = 5;
/** Um envio interrompido no meio fica como SENDING. Depois deste prazo, pode ser retomado. */
const STALE_SENDING_MS = 10 * 60 * 1000;
const MAX_ERROR_LENGTH = 300;
/** A conta comum do Gmail aceita cerca de 500 envios por dia. A margem cobre outros e-mails. */
const DAILY_EMAIL_LIMIT = 450;

const PLATFORM_EMAIL_TYPES: EmailType[] = [
  "NEW_SCHOOL_REQUEST",
  "SCHOOL_APPROVED",
  "SCHOOL_REJECTED",
  "SCHOOL_SUSPENDED",
  "SCHOOL_REACTIVATED",
  "ACCOUNT_ALREADY_EXISTS",
  "SURVEY_CONFIRMATION",
  "MANAGER_INVITATION",
];

export const ROUND_EMAIL_TYPES: EmailType[] = ["ROUND_INVITATION", "ROUND_REMINDER"];

export interface SurveyConfirmationPayload {
  submissionId: string;
  schoolName: string;
  replyTo: string | null;
}

export interface ManagerInvitePayload {
  inviteId: string;
}

/** Null quando o convite foi cancelado, aceito ou venceu enquanto o e-mail esperava. */
async function findManagerInvite({ inviteId }: ManagerInvitePayload) {
  return db.managerInvite.findFirst({
    where: { id: inviteId, expiresAt: { gt: new Date() } },
    select: {
      id: true,
      expiresAt: true,
      school: { select: { name: true } },
      invitedBy: { select: { name: true, email: true } },
    },
  });
}

async function renderConfirmation({ submissionId, schoolName }: SurveyConfirmationPayload) {
  const answers = await db.answer.findMany({
    where: { submissionId },
    select: {
      scaleValue: true,
      textValue: true,
      question: {
        select: {
          text: true,
          position: true,
          section: { select: { title: true, position: true } },
        },
      },
    },
  });

  const ordered = answers.sort(
    (a, b) =>
      a.question.section.position - b.question.section.position ||
      a.question.position - b.question.position,
  );

  const sections: ConfirmationSection[] = [];
  for (const { question, scaleValue, textValue } of ordered) {
    const answer = scaleValue === null ? String(textValue) : formatScaleValue(String(scaleValue));
    const last = sections.at(-1);
    if (last?.title === question.section.title) {
      last.answers.push({ question: question.text, answer });
    } else {
      sections.push({
        title: question.section.title,
        answers: [{ question: question.text, answer }],
      });
    }
  }

  return renderSurveyConfirmationEmail(schoolName, sections);
}

export async function enqueueEmail(
  tx: Prisma.TransactionClient,
  email: OutboxEmail & { recipient: string; schoolId?: string },
) {
  const { id } = await tx.emailOutbox.create({
    data: {
      type: email.type,
      recipient: email.recipient,
      payload: email.payload,
      schoolId: email.schoolId,
    },
    select: { id: true },
  });
  return id;
}

/** Em uma só inserção, porque uma rodada pode ter centenas de professores. */
export async function enqueueRoundEmails(
  tx: Prisma.TransactionClient,
  type: "ROUND_INVITATION" | "ROUND_REMINDER",
  schoolId: string,
  payload: RoundEmailPayload,
  recipients: { invitationId: string; email: string }[],
) {
  const data = recipients.map(({ invitationId, email }) => ({
    type,
    schoolId,
    invitationId,
    recipient: email,
    payload: { ...payload },
  }));
  await tx.emailOutbox.createMany({ data });
}

/** Condição dos e-mails prontos para envio, incluindo os interrompidos há tempo demais. */
export function deliverableWhere(): Prisma.EmailOutboxWhereInput {
  return {
    OR: [
      { status: "PENDING" },
      { status: "SENDING", updatedAt: { lt: new Date(Date.now() - STALE_SENDING_MS) } },
    ],
  };
}

/**
 * Convites e lembretes prontos para envio. Com a rodada encerrada, eles ficam na fila sem sair, e
 * voltam a contar se o gestor a reabrir.
 */
export function deliverableRoundEmailsWhere(schoolId: string, roundId?: string) {
  return {
    ...deliverableWhere(),
    type: { in: ROUND_EMAIL_TYPES },
    invitation: { schoolId, roundId, round: openRoundWhere() },
  } satisfies Prisma.EmailOutboxWhereInput;
}

/** Envia um e-mail da fila. A troca de status garante que só uma execução o envie. */
export async function deliverEmail(id: string) {
  const { count } = await db.emailOutbox.updateMany({
    where: {
      id,
      attempts: { lt: MAX_ATTEMPTS },
      OR: [{ status: "FAILED" }, ...(deliverableWhere().OR ?? [])],
      // A rodada pode encerrar, ou a escola ser suspensa, entre a escolha do lote e o envio.
      NOT: {
        type: { in: ROUND_EMAIL_TYPES },
        invitation: { round: { NOT: { ...openRoundWhere(), school: { status: "APPROVED" } } } },
      },
    },
    data: { status: "SENDING", attempts: { increment: 1 } },
  });
  if (count === 0) return;

  const row = await db.emailOutbox.findUniqueOrThrow({
    where: { id },
    include: {
      invitation: {
        select: {
          tokenVersion: true,
          cancelledAt: true,
          reopenedAt: true,
          submissions: { select: { status: true } },
          round: { select: { closesAt: true } },
        },
      },
    },
  });

  const managerInvite =
    row.type === "MANAGER_INVITATION"
      ? await findManagerInvite(row.payload as unknown as ManagerInvitePayload)
      : null;

  // O motivo do e-mail pode ter deixado de existir enquanto ele esperava na fila.
  const isObsolete =
    Boolean(row.invitation?.cancelledAt) ||
    (row.type === "MANAGER_INVITATION" && !managerInvite) ||
    (row.type === "ROUND_REMINDER" &&
      row.invitation !== null &&
      responseStatus(row.invitation) === "SUBMITTED");
  if (isObsolete) {
    await db.emailOutbox.delete({ where: { id } });
    return;
  }

  const isRoundEmail = ROUND_EMAIL_TYPES.includes(row.type);

  try {
    if (row.type === "SURVEY_CONFIRMATION") {
      const payload = row.payload as unknown as SurveyConfirmationPayload;
      await getEmailProvider().send({
        to: row.recipient,
        ...(await renderConfirmation(payload)),
        senderName: `${payload.schoolName} via TPACK`,
        replyTo: payload.replyTo ?? undefined,
      });
    } else if (row.invitationId && row.invitation) {
      const type = row.type as "ROUND_INVITATION" | "ROUND_REMINDER";
      const payload: RoundEmailPayload = {
        ...(row.payload as unknown as RoundEmailPayload),
        // O prazo pode ter mudado enquanto o e-mail esperava na fila.
        closesAt: row.invitation.round.closesAt.toISOString(),
      };
      const link = invitationLink(row.invitationId, row.invitation.tokenVersion);
      await getEmailProvider().send({
        to: row.recipient,
        ...renderRoundEmail(type, payload, link),
        senderName: `${payload.schoolName} via TPACK`,
        replyTo: payload.replyTo ?? undefined,
      });
    } else if (managerInvite) {
      const { school, invitedBy, expiresAt } = managerInvite;
      await getEmailProvider().send({
        to: row.recipient,
        ...renderManagerInviteEmail(
          { schoolName: school.name, inviterName: invitedBy?.name ?? null, expiresAt },
          managerInviteLink(managerInvite.id, expiresAt),
        ),
        senderName: `${school.name} via TPACK`,
        replyTo: invitedBy?.email,
      });
    } else {
      const email = renderOutboxEmail({ type: row.type, payload: row.payload } as OutboxEmail);
      await getEmailProvider().send({ to: row.recipient, ...email });
    }

    const sentAt = new Date();
    await db.emailOutbox.update({
      where: { id },
      data: { status: "SENT", sentAt, lastError: null },
    });
    if (row.invitationId && isRoundEmail) {
      await db.invitation.update({
        where: { id: row.invitationId },
        data: {
          deliveryStatus: "SENT",
          lastSentAt: sentAt,
          ...(row.type === "ROUND_REMINDER" && { lastReminderAt: sentAt }),
        },
      });
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Erro desconhecido";
    await db.emailOutbox.update({
      where: { id },
      data: { status: "FAILED", lastError: message.slice(0, MAX_ERROR_LENGTH) },
    });
    if (row.invitationId && isRoundEmail) {
      await db.invitation.update({
        where: { id: row.invitationId },
        data: { deliveryStatus: "FAILED" },
      });
    }
    console.error(`Falha ao enviar o e-mail ${id} (${row.type})`, errorSummary(error));
  }
}

export function deliverInBackground(ids: string[]) {
  runInBackground(
    Promise.all(ids.map(deliverEmail)).catch((error: unknown) =>
      console.error("Falha ao processar a fila", errorSummary(error)),
    ),
  );
}

/** Quantos envios ainda cabem na cota diária da conta, somando todas as escolas. */
export async function getRemainingDailyEmails() {
  const sent = await db.emailOutbox.count({
    where: { status: "SENT", sentAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
  });
  return Math.max(0, DAILY_EMAIL_LIMIT - sent);
}

const failedPlatformEmails: Prisma.EmailOutboxWhereInput = {
  type: { in: PLATFORM_EMAIL_TYPES },
  status: "FAILED",
  attempts: { lt: MAX_ATTEMPTS },
};

export async function countFailedPlatformEmails() {
  return db.emailOutbox.count({ where: failedPlatformEmails });
}

export async function retryFailedPlatformEmails() {
  const rows = await db.emailOutbox.findMany({
    where: failedPlatformEmails,
    select: { id: true },
    take: 20,
  });
  await Promise.all(rows.map(({ id }) => deliverEmail(id)));
  return rows.length;
}

/**
 * Não passa pela fila, porque o link é uma credencial e não pode ficar gravado no banco.
 * Roda em segundo plano para a resposta não revelar, pelo tempo, se o e-mail existe.
 */
export async function sendPasswordResetEmail(to: string, url: string) {
  try {
    await getEmailProvider().send({ to, ...renderPasswordResetEmail(url) });
  } catch (error) {
    console.error("Falha ao enviar o e-mail de redefinição de senha", errorSummary(error));
  }
}
