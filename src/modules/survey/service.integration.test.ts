import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, readEmails } from "@tests/support/emails";
import { createOpenInvitation, resetDatabase, testDb } from "@tests/support/factories";
import { createInvitationToken } from "@/modules/invitations/token";
import { resolveInvitationLink } from "@/modules/invitations/service";
import { deleteTeacher } from "@/modules/teachers/service";
import { getRoundDetail, processRoundEmails, resendInvitation } from "@/modules/rounds/service";
import { CONSENT_VERSION } from "./consent";
import { giveConsent, loadSurvey, saveAnswer, submitSurvey } from "./service";

async function setup() {
  const context = await createOpenInvitation({ schoolName: "Escola A" });
  return { ...context, token: createInvitationToken(context.invitation.id, 1) };
}

async function fillAll(context: Awaited<ReturnType<typeof setup>>, value = "3.7") {
  for (const question of context.scaleQuestions) {
    expect(await saveAnswer(context.token, question.id, value)).toEqual({ ok: true });
  }
}

async function draftOf(invitationId: string) {
  return testDb.submission.findFirst({
    where: { invitationId, status: "DRAFT" },
    include: { answers: true },
  });
}

beforeEach(async () => {
  await resetDatabase();
  clearEmails();
});

describe("aceite", () => {
  it("registra a data e a versão do texto", async () => {
    const { token, invitation } = await setup();

    expect(await giveConsent(token)).toEqual({ ok: true });

    const draft = await draftOf(invitation.id);
    expect(draft?.consentAt).not.toBeNull();
    expect(draft?.consentVersion).toBe(CONSENT_VERSION);
  });

  it("não cria dois rascunhos, mesmo com pedidos simultâneos", async () => {
    const { token, invitation } = await setup();

    await Promise.all([giveConsent(token), giveConsent(token), giveConsent(token)]);

    expect(await testDb.submission.count({ where: { invitationId: invitation.id } })).toBe(1);
  });

  it("é exigido antes de salvar respostas", async () => {
    const { token, scaleQuestions, invitation } = await setup();

    expect(await saveAnswer(token, String(scaleQuestions[0]?.id), "3.7")).toEqual({
      ok: false,
      reason: "consent_required",
    });
    expect(await testDb.answer.count()).toBe(0);
    expect(await draftOf(invitation.id)).toBeNull();
  });

  it("abrir o link não cria preenchimento: só o aceite conta como início", async () => {
    const { token, invitation, round, school } = await setup();

    await loadSurvey(token);

    expect(await draftOf(invitation.id)).toBeNull();
    const detail = await getRoundDetail(school.id, round.id);
    expect(detail?.invitations[0]?.response).toBe("NOT_STARTED");

    await giveConsent(token);
    expect((await getRoundDetail(school.id, round.id))?.invitations[0]?.response).toBe(
      "IN_PROGRESS",
    );
  });
});

describe("salvamento das respostas", () => {
  it.each(["1", "1.0", "3.7", "4.9", "5", "5.0"])("aceita %s", async (value) => {
    const context = await setup();
    await giveConsent(context.token);

    expect(await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), value)).toEqual({
      ok: true,
    });
  });

  it.each(["0", "0.9", "5.1", "6", "3.75", "abc", "", "3,7", "-1", "1e0", " 3"])(
    "recusa %j",
    async (value) => {
      const context = await setup();
      await giveConsent(context.token);

      expect(await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), value)).toEqual(
        { ok: false, reason: "invalid_answer" },
      );
      expect(await testDb.answer.count()).toBe(0);
    },
  );

  it("guarda o valor com uma casa decimal e atualiza sem duplicar", async () => {
    const context = await setup();
    const questionId = String(context.scaleQuestions[0]?.id);
    await giveConsent(context.token);

    await saveAnswer(context.token, questionId, "2.3");
    await saveAnswer(context.token, questionId, "4.8");

    const answers = await testDb.answer.findMany();
    expect(answers).toHaveLength(1);
    expect(String(answers[0]?.scaleValue)).toBe("4.8");
  });

  it("retoma do mesmo ponto ao abrir o link de novo", async () => {
    const context = await setup();
    const questionId = String(context.scaleQuestions[0]?.id);
    await giveConsent(context.token);
    await saveAnswer(context.token, questionId, "2.3");

    const { view } = await loadSurvey(context.token);

    expect(view).toMatchObject({
      state: "available",
      hasConsented: true,
      answers: { [questionId]: "2.3" },
    });
  });

  it("recusa questão inexistente e valor de escala em questão de texto", async () => {
    const context = await setup();
    await giveConsent(context.token);

    expect(await saveAnswer(context.token, "inexistente", "3.7")).toMatchObject({ ok: false });
    expect(
      await saveAnswer(context.token, context.commentQuestion.id, "x".repeat(2001)),
    ).toMatchObject({ ok: false, reason: "invalid_answer" });
  });

  it("salva o comentário e apaga quando fica vazio", async () => {
    const context = await setup();
    await giveConsent(context.token);

    await saveAnswer(context.token, context.commentQuestion.id, "  Bom questionário  ");
    expect((await testDb.answer.findFirstOrThrow()).textValue).toBe("Bom questionário");

    await saveAnswer(context.token, context.commentQuestion.id, "   ");
    expect(await testDb.answer.count()).toBe(0);
  });

  it("limita salvamentos por convite", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await testDb.rateLimit.create({
      data: {
        id: "teste",
        key: `survey:${context.invitation.id}`,
        count: 240,
        lastRequest: BigInt(Date.now()),
      },
    });

    expect(await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), "3")).toEqual({
      ok: false,
      reason: "rate_limited",
    });
  });
});

describe("acesso pelo link", () => {
  it.each([
    ["sem aceite", (token: string) => giveConsent(token)],
    ["ao salvar", (token: string) => saveAnswer(token, "qualquer", "3")],
    ["ao enviar", (token: string) => submitSurvey(token)],
  ])("recusa link falso %s", async (_name, operation) => {
    const { invitation } = await setup();

    expect(await operation(`${invitation.id}.assinaturafalsa`)).toEqual({
      ok: false,
      reason: "unavailable",
    });
  });

  it("recusa link substituído depois do reenvio", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await resendInvitation(context.school.id, context.user.id, context.invitation.id);

    expect(await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), "3")).toEqual({
      ok: false,
      reason: "unavailable",
    });

    const newToken = createInvitationToken(context.invitation.id, 2);
    expect(await saveAnswer(newToken, String(context.scaleQuestions[0]?.id), "3")).toEqual({
      ok: true,
    });
  });

  it("recusa respostas depois do prazo", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await testDb.round.update({
      where: { id: context.round.id },
      data: { closesAt: new Date(Date.now() - 1000) },
    });

    expect(await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), "3")).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(await submitSurvey(context.token)).toEqual({ ok: false, reason: "unavailable" });
  });

  it("não abre nem recebe respostas com a escola suspensa, e volta de onde parou", async () => {
    const context = await setup();
    const { token, school, scaleQuestions } = context;
    const [first, second] = scaleQuestions;
    await giveConsent(token);
    await saveAnswer(token, String(first?.id), "4.2");
    const setStatus = (status: "APPROVED" | "SUSPENDED") =>
      testDb.school.update({ where: { id: school.id }, data: { status } });

    await setStatus("SUSPENDED");

    expect((await resolveInvitationLink(token)).state).toBe("suspended");
    expect(await saveAnswer(token, String(second?.id), "3.7")).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect(await submitSurvey(token)).toEqual({ ok: false, reason: "unavailable" });

    await setStatus("APPROVED");

    const { view } = await loadSurvey(token);
    expect(view).toMatchObject({ state: "available", answers: { [String(first?.id)]: "4.2" } });
  });

  it("o link de um convite não alcança as respostas de outro", async () => {
    const first = await setup();
    const second = await setup();
    await giveConsent(first.token);
    await giveConsent(second.token);
    await saveAnswer(first.token, String(first.scaleQuestions[0]?.id), "1.1");

    const { view } = await loadSurvey(second.token);

    expect(view).toMatchObject({ answers: {} });
  });
});

describe("envio final", () => {
  it("exige todas as questões de escala, mas não o comentário", async () => {
    const context = await setup();
    await giveConsent(context.token);
    const [first, ...others] = context.scaleQuestions;
    for (const question of others) await saveAnswer(context.token, question.id, "3");

    expect(await submitSurvey(context.token)).toEqual({ ok: false, reason: "incomplete" });

    await saveAnswer(context.token, String(first?.id), "3");
    expect(await submitSurvey(context.token)).toEqual({ ok: true });
  });

  it("não aceita só o comentário no lugar de uma questão de escala", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await saveAnswer(context.token, context.commentQuestion.id, "Comentário");

    expect(await submitSurvey(context.token)).toEqual({ ok: false, reason: "incomplete" });
  });

  it("registra o envio, trava as respostas e informa que já foi enviada", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context);

    expect(await submitSurvey(context.token)).toEqual({ ok: true });

    const submission = await testDb.submission.findFirstOrThrow({
      where: { invitationId: context.invitation.id },
    });
    expect(submission.status).toBe("SUBMITTED");
    expect(submission.submittedAt).not.toBeNull();
    expect((await resolveInvitationLink(context.token)).state).toBe("submitted");
    expect(await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), "1")).toEqual({
      ok: false,
      reason: "unavailable",
    });
    expect((await getRoundDetail(context.school.id, context.round.id))?.answered).toBe(1);
  });

  it("uma resposta tem efeito uma só vez, mesmo com envios simultâneos", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context);

    const results = await Promise.all([
      submitSurvey(context.token),
      submitSurvey(context.token),
      submitSurvey(context.token),
    ]);

    expect(results.filter((result) => result.ok).length).toBeGreaterThanOrEqual(1);
    expect(
      await testDb.submission.count({
        where: { invitationId: context.invitation.id, status: "SUBMITTED" },
      }),
    ).toBe(1);
    expect(await testDb.emailOutbox.count({ where: { type: "SURVEY_CONFIRMATION" } })).toBe(1);
  });

  it("uma resposta salva junto com o envio não entra em um preenchimento já enviado", async () => {
    const context = await setup();
    const questionId = String(context.scaleQuestions[0]?.id);
    await giveConsent(context.token);
    await fillAll(context, "3.0");

    await Promise.all([submitSurvey(context.token), saveAnswer(context.token, questionId, "1.0")]);

    const submission = await testDb.submission.findFirstOrThrow({
      where: { invitationId: context.invitation.id },
      include: { answers: { where: { questionId } } },
    });
    expect(submission.status).toBe("SUBMITTED");
    expect(["3", "1"]).toContain(String(submission.answers[0]?.scaleValue));
    expect(submission.answers).toHaveLength(1);
  });

  it("envia a cópia das respostas por e-mail ao professor", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context, "3.7");
    await saveAnswer(context.token, context.commentQuestion.id, "Meu comentário");

    await submitSurvey(context.token);

    await vi.waitFor(() => expect(readEmails()).toHaveLength(1));
    const [email] = readEmails();
    expect(email?.to).toBe(context.teacher.email);
    expect(email?.subject).toContain("Recebemos sua resposta");
    expect(email?.text).toContain("3,7");
    expect(email?.text).toContain("Conhecimento pedagógico");
    expect(email?.text).toContain("Meu comentário");
  });

  it("não guarda as respostas na fila de e-mails", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context);
    await saveAnswer(context.token, context.commentQuestion.id, "Comentário secreto");

    await submitSurvey(context.token);

    const row = await testDb.emailOutbox.findFirstOrThrow();
    expect(JSON.stringify(row)).not.toContain("Comentário secreto");
  });

  it("a confirmação não altera o status de envio do convite nem entra no lote da rodada", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context);
    await testDb.invitation.update({
      where: { id: context.invitation.id },
      data: { deliveryStatus: "SENT", lastSentAt: new Date(0) },
    });

    await submitSurvey(context.token);
    await vi.waitFor(() => expect(readEmails()).toHaveLength(1));

    const invitation = await testDb.invitation.findUniqueOrThrow({
      where: { id: context.invitation.id },
    });
    expect(invitation.lastSentAt).toEqual(new Date(0));
    expect(await processRoundEmails(context.school.id, context.round.id)).toMatchObject({
      processed: 0,
      remaining: 0,
    });
  });
});

describe("nova resposta pedida pelo gestor", () => {
  async function answeredThenReopened() {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context, "2.0");
    await submitSurvey(context.token);
    await resendInvitation(context.school.id, context.user.id, context.invitation.id);
    return { ...context, token: createInvitationToken(context.invitation.id, 2) };
  }

  it("começa vazia, pede novo aceite e mantém a anterior até o novo envio", async () => {
    const context = await answeredThenReopened();

    const { view } = await loadSurvey(context.token);
    expect(view).toMatchObject({ state: "available", hasConsented: false, answers: {} });

    await giveConsent(context.token);
    await saveAnswer(context.token, String(context.scaleQuestions[0]?.id), "5");

    const old = await testDb.submission.findFirstOrThrow({
      where: { invitationId: context.invitation.id, status: "SUBMITTED" },
      include: { answers: { take: 1 } },
    });
    expect(String(old.answers[0]?.scaleValue)).toBe("2");
  });

  it("depois do envio, a anterior fica no histórico como substituída", async () => {
    const context = await answeredThenReopened();
    await giveConsent(context.token);
    await fillAll(context, "4.5");

    expect(await submitSurvey(context.token)).toEqual({ ok: true });

    const submissions = await testDb.submission.findMany({
      where: { invitationId: context.invitation.id },
      orderBy: { startedAt: "asc" },
      include: { answers: { take: 1 } },
    });
    expect(submissions.map((submission) => submission.status)).toEqual(["SUPERSEDED", "SUBMITTED"]);
    expect(String(submissions[0]?.answers[0]?.scaleValue)).toBe("2");
    expect(String(submissions[1]?.answers[0]?.scaleValue)).toBe("4.5");

    const invitation = await testDb.invitation.findUniqueOrThrow({
      where: { id: context.invitation.id },
    });
    expect(invitation.reopenedAt).toBeNull();
    expect((await resolveInvitationLink(context.token)).state).toBe("submitted");
  });
});

describe("exclusão definitiva", () => {
  it("apaga o e-mail de confirmação, inclusive se ainda não foi enviado", async () => {
    const context = await setup();
    await giveConsent(context.token);
    await fillAll(context);
    await submitSurvey(context.token);
    await testDb.teacher.update({
      where: { id: context.teacher.id },
      data: { archivedAt: new Date() },
    });

    await deleteTeacher(context.school.id, context.user.id, context.teacher.id);

    expect(await testDb.emailOutbox.count({ where: { recipient: context.teacher.email } })).toBe(0);
    expect(await testDb.answer.count()).toBe(context.scaleQuestions.length);
  });
});
