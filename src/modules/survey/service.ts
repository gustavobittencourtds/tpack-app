import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/lib/db";
import { consumeRateLimit } from "@/lib/rate-limit";
import { getRoundContactEmail } from "@/modules/access/service";
import { deliverInBackground, type SurveyConfirmationPayload } from "@/modules/email/service";
import { resolveInvitationLink, type InvitationLinkState } from "@/modules/invitations/service";
import { CONSENT_VERSION } from "./consent";
import { commentSchema, scaleValueSchema } from "./schemas";

// O acesso vem só do link assinado: nenhuma função aceita um identificador de convite do navegador.

const SAVES_PER_MINUTE = { max: 240, windowSeconds: 60 };

export type SurveyFailure =
  "unavailable" | "rate_limited" | "consent_required" | "invalid_answer" | "incomplete";

export type SurveyResult = { ok: true } | { ok: false; reason: SurveyFailure };

export interface SurveySection {
  id: string;
  title: string;
  questions: { id: string; type: "SCALE" | "TEXT"; text: string; note: string | null }[];
}

export type SurveyView =
  | { state: Exclude<InvitationLinkState["state"], "available"> }
  | {
      state: "available";
      schoolName: string;
      closesAt: Date;
      contactEmail: string | null;
      intro: string[];
      hasConsented: boolean;
      sections: SurveySection[];
      answers: Record<string, string>;
    };

async function availableInvitation(token: string) {
  const link = await resolveInvitationLink(token);
  return link.state === "available" ? link : null;
}

export async function loadSurvey(token: string): Promise<{
  link: InvitationLinkState;
  view: SurveyView;
}> {
  const link = await resolveInvitationLink(token);
  if (link.state !== "available") return { link, view: { state: link.state } };

  const invitation = await db.invitation.findUniqueOrThrow({
    where: { id: link.invitationId },
    select: {
      schoolId: true,
      round: {
        select: {
          createdById: true,
          instrument: {
            select: {
              intro: true,
              sections: {
                orderBy: { position: "asc" },
                select: {
                  id: true,
                  title: true,
                  questions: {
                    orderBy: { position: "asc" },
                    select: { id: true, type: true, text: true, note: true },
                  },
                },
              },
            },
          },
        },
      },
      submissions: {
        where: { status: "DRAFT" },
        select: {
          consentAt: true,
          answers: { select: { questionId: true, scaleValue: true, textValue: true } },
        },
      },
    },
  });

  const draft = invitation.submissions[0];
  const answers: Record<string, string> = {};
  for (const answer of draft?.answers ?? []) {
    answers[answer.questionId] =
      answer.scaleValue === null ? String(answer.textValue ?? "") : String(answer.scaleValue);
  }

  return {
    link,
    view: {
      state: "available",
      schoolName: link.schoolName,
      closesAt: link.closesAt,
      contactEmail: await getRoundContactEmail(
        db,
        invitation.schoolId,
        invitation.round.createdById,
      ),
      intro: invitation.round.instrument.intro as string[],
      hasConsented: Boolean(draft?.consentAt),
      sections: invitation.round.instrument.sections,
      answers,
    },
  };
}

/** Registra o aceite e abre o preenchimento. Repetir o pedido não cria outro rascunho. */
export async function giveConsent(token: string): Promise<SurveyResult> {
  const link = await availableInvitation(token);
  if (!link) return { ok: false, reason: "unavailable" };

  const existing = await db.submission.findFirst({
    where: { invitationId: link.invitationId, status: "DRAFT" },
    select: { id: true },
  });
  if (existing) return { ok: true };

  try {
    await db.submission.create({
      data: {
        invitationId: link.invitationId,
        consentAt: new Date(),
        consentVersion: CONSENT_VERSION,
      },
    });
  } catch {
    // Dois pedidos simultâneos: o índice único permite só um rascunho, e o outro já foi criado.
    const created = await db.submission.count({
      where: { invitationId: link.invitationId, status: "DRAFT" },
    });
    if (created === 0) throw new Error("Não foi possível registrar o aceite");
  }
  return { ok: true };
}

/**
 * Trava o rascunho até o fim da transação, para uma resposta não ser gravada em um preenchimento
 * que outra requisição acabou de enviar.
 */
async function lockDraft(tx: Prisma.TransactionClient, invitationId: string) {
  const draft = await tx.submission.findFirst({
    where: { invitationId, status: "DRAFT" },
    select: { id: true },
  });
  if (!draft) return null;

  const { count } = await tx.submission.updateMany({
    where: { id: draft.id, status: "DRAFT" },
    data: { updatedAt: new Date() },
  });
  return count === 1 ? draft : null;
}

export async function saveAnswer(
  token: string,
  questionId: string,
  value: string,
): Promise<SurveyResult> {
  const link = await availableInvitation(token);
  if (!link) return { ok: false, reason: "unavailable" };

  if (!(await consumeRateLimit(`survey:${link.invitationId}`, SAVES_PER_MINUTE))) {
    return { ok: false, reason: "rate_limited" };
  }

  // Só aceita questões do instrumento desta rodada.
  const question = await db.question.findFirst({
    where: {
      id: questionId,
      section: {
        instrument: { rounds: { some: { invitations: { some: { id: link.invitationId } } } } },
      },
    },
    select: { type: true },
  });
  if (!question) return { ok: false, reason: "invalid_answer" };

  const isScale = question.type === "SCALE";
  const parsed = (isScale ? scaleValueSchema : commentSchema).safeParse(value);
  if (!parsed.success) return { ok: false, reason: "invalid_answer" };

  return db.$transaction(async (tx): Promise<SurveyResult> => {
    const draft = await lockDraft(tx, link.invitationId);
    if (!draft) return { ok: false, reason: "consent_required" };

    const where = { submissionId_questionId: { submissionId: draft.id, questionId } };

    if (!isScale && parsed.data.trim() === "") {
      await tx.answer.deleteMany({ where: { submissionId: draft.id, questionId } });
      return { ok: true };
    }

    const fields = isScale
      ? { scaleValue: parsed.data, textValue: null }
      : { scaleValue: null, textValue: parsed.data.trim() };

    await tx.answer.upsert({
      where,
      update: fields,
      create: { submissionId: draft.id, questionId, ...fields },
    });
    return { ok: true };
  });
}

/**
 * Envio final. Valida as obrigatórias, substitui a resposta anterior, se houver, e registra o
 * e-mail de confirmação em uma só transação.
 */
export async function submitSurvey(token: string): Promise<SurveyResult> {
  const link = await availableInvitation(token);
  if (!link) return { ok: false, reason: "unavailable" };

  const emailId = await db.$transaction(async (tx) => {
    const draft = await lockDraft(tx, link.invitationId);
    if (!draft) return "consent_required" as const;

    const invitation = await tx.invitation.findUniqueOrThrow({
      where: { id: link.invitationId },
      select: {
        schoolId: true,
        teacher: { select: { email: true } },
        round: { select: { instrumentId: true, createdById: true } },
      },
    });

    const missing = await tx.question.count({
      where: {
        type: "SCALE",
        section: { instrumentId: invitation.round.instrumentId },
        answers: { none: { submissionId: draft.id } },
      },
    });
    if (missing > 0) return "incomplete" as const;

    await tx.submission.updateMany({
      where: { invitationId: link.invitationId, status: "SUBMITTED" },
      data: { status: "SUPERSEDED" },
    });
    await tx.submission.update({
      where: { id: draft.id },
      data: { status: "SUBMITTED", submittedAt: new Date() },
    });
    await tx.invitation.update({
      where: { id: link.invitationId },
      data: { reopenedAt: null },
    });

    if (!invitation.teacher) return null;

    const payload: SurveyConfirmationPayload = {
      submissionId: draft.id,
      schoolName: link.schoolName,
      replyTo: await getRoundContactEmail(tx, invitation.schoolId, invitation.round.createdById),
    };
    const { id } = await tx.emailOutbox.create({
      data: {
        type: "SURVEY_CONFIRMATION",
        schoolId: invitation.schoolId,
        invitationId: link.invitationId,
        recipient: invitation.teacher.email,
        payload: { ...payload },
      },
      select: { id: true },
    });
    return id;
  });

  if (emailId === "incomplete") return { ok: false, reason: "incomplete" };
  if (emailId === "consent_required") return { ok: false, reason: "consent_required" };

  // Em segundo plano: uma falha no e-mail não pode parecer falha no envio das respostas.
  if (emailId) deliverInBackground([emailId]);
  return { ok: true };
}
