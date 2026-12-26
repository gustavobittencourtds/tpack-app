import { beforeEach, describe, expect, it } from "vitest";
import { clearEmails, extractLink, readEmails } from "@tests/support/emails";
import {
  addManager,
  createManager,
  createTeachers,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { deliverEmail } from "@/modules/email/service";
import { resolveInvitationLink } from "@/modules/invitations/service";
import { loadSurvey } from "@/modules/survey/service";
import { archiveTeacher, deleteTeacher } from "@/modules/teachers/service";
import { parseDeadline, toDateInputValue, type RoundInput } from "./schemas";
import {
  addTeachersToRound,
  cancelInvitation,
  closeRound,
  deleteDraftRound,
  extendRound,
  getRoundDetail,
  getRoundToRepeat,
  listRounds,
  openRound,
  processRoundEmails,
  remindPendingTeachers,
  resendInvitation,
  saveDraftRound,
} from "./service";

const FUTURE = parseDeadline(toDateInputValue(new Date(Date.now() + 7 * 86_400_000))) as Date;

function input(teacherIds: string[], overrides: Partial<RoundInput> = {}): RoundInput {
  return {
    title: null,
    closesAt: FUTURE,
    inviteMessage: null,
    autoReminders: false,
    teacherIds,
    ...overrides,
  };
}

async function setup(teacherCount = 3) {
  const { user, school } = await createManager({ schoolName: "Escola A" });
  const teachers = await createTeachers(school.id, teacherCount);
  return { schoolId: school.id, userId: user.id, userEmail: user.email, teachers };
}

async function openedRound(
  context: Awaited<ReturnType<typeof setup>>,
  overrides: Partial<RoundInput> = {},
) {
  const roundId = await saveDraftRound(
    context.schoolId,
    context.userId,
    input(
      context.teachers.map((teacher) => teacher.id),
      overrides,
    ),
  );
  await openRound(context.schoolId, context.userId, roundId);
  return roundId;
}

async function drainQueue(schoolId: string, roundId: string) {
  let progress = await processRoundEmails(schoolId, roundId);
  while (progress.remaining > 0) progress = await processRoundEmails(schoolId, roundId);
  return progress;
}

function linkFor(email: string) {
  const messages = readEmails().filter((message) => message.to === email);
  const last = messages.at(-1);
  return extractLink(String(last?.text), /http\S+\/q\/\S+/);
}

function tokenOf(link: string) {
  return String(link.split("/q/")[1]);
}

async function answer(invitationId: string) {
  return testDb.submission.create({
    data: { invitationId, status: "SUBMITTED", submittedAt: new Date() },
  });
}

async function invitationOf(roundId: string, teacherId: string) {
  return testDb.invitation.findFirstOrThrow({ where: { roundId, teacherId } });
}

beforeEach(async () => {
  await resetDatabase();
  clearEmails();
});

describe("instrumento", () => {
  it("tem 7 construtos com 4 questões, TDIC e comentário", async () => {
    const instrument = await testDb.instrument.findUniqueOrThrow({
      where: { key: "tpack-xs-v1" },
      include: {
        sections: { orderBy: { position: "asc" }, include: { questions: true } },
      },
    });

    const constructs = instrument.sections.filter((section) => section.kind === "CONSTRUCT");
    expect(constructs.map((section) => section.key)).toEqual([
      "PK",
      "CK",
      "TK",
      "PCK",
      "TPK",
      "TCK",
      "TPACK",
    ]);
    expect(constructs.every((section) => section.questions.length === 4)).toBe(true);
    expect(instrument.sections.at(-2)?.questions).toHaveLength(3);
    expect(instrument.sections.at(-1)?.questions[0]?.type).toBe("TEXT");
    expect(instrument.sections.flatMap((section) => section.questions)).toHaveLength(32);
  });
});

describe("regras no banco", () => {
  it("recusa valor fora da escala de 1 a 5", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);
    const invitation = await invitationOf(roundId, String(context.teachers[0]?.id));
    const submission = await answer(invitation.id);
    const question = await testDb.question.findFirstOrThrow({ where: { type: "SCALE" } });

    const create = (scaleValue: string) =>
      testDb.answer.create({
        data: { submissionId: submission.id, questionId: question.id, scaleValue },
      });

    await expect(create("5.1")).rejects.toThrow();
    await expect(create("0.9")).rejects.toThrow();
    await expect(create("3.7")).resolves.toBeDefined();
  });

  it("não permite duas respostas válidas nem dois rascunhos no mesmo convite", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);
    const { id: invitationId } = await invitationOf(roundId, String(context.teachers[0]?.id));

    await answer(invitationId);
    await testDb.submission.create({ data: { invitationId, status: "DRAFT" } });

    await expect(answer(invitationId)).rejects.toThrow();
    await expect(
      testDb.submission.create({ data: { invitationId, status: "DRAFT" } }),
    ).rejects.toThrow();
  });

  it("não permite convite ligando rodada de uma escola a professor de outra", async () => {
    const contextA = await setup(1);
    const roundId = await saveDraftRound(contextA.schoolId, contextA.userId, input([]));
    const { school } = await createManager();
    const [foreign] = await createTeachers(school.id, 1);

    await expect(
      testDb.invitation.create({
        data: { roundId, schoolId: contextA.schoolId, teacherId: String(foreign?.id) },
      }),
    ).rejects.toThrow();
    await expect(
      testDb.invitation.create({
        data: { roundId, schoolId: school.id, teacherId: String(foreign?.id) },
      }),
    ).rejects.toThrow();
  });
});

describe("ciclo da rodada", () => {
  it("rascunho não recebe número nem envia e-mail", async () => {
    const context = await setup();

    const roundId = await saveDraftRound(
      context.schoolId,
      context.userId,
      input(context.teachers.map((teacher) => teacher.id)),
    );

    const detail = await getRoundDetail(context.schoolId, roundId);
    expect(detail).toMatchObject({ status: "DRAFT", number: null, invited: 3, pendingEmails: 0 });
    expect(readEmails()).toHaveLength(0);
  });

  it("editar o rascunho substitui os professores escolhidos", async () => {
    const context = await setup();
    const roundId = await saveDraftRound(
      context.schoolId,
      context.userId,
      input(context.teachers.map((teacher) => teacher.id)),
    );

    await saveDraftRound(
      context.schoolId,
      context.userId,
      input([String(context.teachers[0]?.id)], { title: "Novo título" }),
      roundId,
    );

    expect(await getRoundDetail(context.schoolId, roundId)).toMatchObject({
      title: "Novo título",
      invited: 1,
    });
  });

  it("abrir numera em sequência por escola, sem contar rascunhos descartados", async () => {
    const context = await setup(1);
    const ids = [String(context.teachers[0]?.id)];

    const discarded = await saveDraftRound(context.schoolId, context.userId, input(ids));
    await deleteDraftRound(context.schoolId, discarded);
    const first = await openedRound(context);
    const second = await openedRound(context);

    expect((await getRoundDetail(context.schoolId, first))?.number).toBe(1);
    expect((await getRoundDetail(context.schoolId, second))?.number).toBe(2);
  });

  it("numera sem repetir, mesmo abrindo várias ao mesmo tempo", async () => {
    const context = await setup(1);
    const ids = [String(context.teachers[0]?.id)];
    const drafts = await Promise.all(
      Array.from({ length: 4 }, () => saveDraftRound(context.schoolId, context.userId, input(ids))),
    );

    await Promise.all(drafts.map((id) => openRound(context.schoolId, context.userId, id)));

    const numbers = (await listRounds(context.schoolId)).map((round) => round.number).sort();
    expect(numbers).toEqual([1, 2, 3, 4]);
  });

  it("permite várias rodadas abertas ao mesmo tempo", async () => {
    const context = await setup(1);

    await openedRound(context);
    await openedRound(context);

    const rounds = await listRounds(context.schoolId);
    expect(rounds.filter((round) => round.effectiveStatus === "OPEN")).toHaveLength(2);
  });

  it("não abre duas vezes, sem professores ou com prazo passado", async () => {
    const context = await setup(1);
    const ids = [String(context.teachers[0]?.id)];

    const once = await saveDraftRound(context.schoolId, context.userId, input(ids));
    await openRound(context.schoolId, context.userId, once);
    await expect(openRound(context.schoolId, context.userId, once)).rejects.toThrow(
      "não encontrada",
    );

    const empty = await saveDraftRound(context.schoolId, context.userId, input([]));
    await expect(openRound(context.schoolId, context.userId, empty)).rejects.toThrow(
      "pelo menos um professor",
    );

    const late = await saveDraftRound(
      context.schoolId,
      context.userId,
      input(ids, { closesAt: new Date(Date.now() - 1000) }),
    );
    await expect(openRound(context.schoolId, context.userId, late)).rejects.toThrow("futura");

    expect(await testDb.emailOutbox.count()).toBe(1);
  });

  it("não convida quem foi arquivado depois de escolhido no rascunho", async () => {
    const context = await setup(2);
    const [kept, archived] = context.teachers;
    const roundId = await saveDraftRound(
      context.schoolId,
      context.userId,
      input(context.teachers.map((teacher) => teacher.id)),
    );

    await archiveTeacher(context.schoolId, context.userId, String(archived?.id));
    await openRound(context.schoolId, context.userId, roundId);
    await drainQueue(context.schoolId, roundId);

    expect(readEmails().map((email) => email.to)).toEqual([kept?.email]);
  });

  it("guarda a área e a etapa do momento do envio", async () => {
    const context = await setup(1);
    const teacherId = String(context.teachers[0]?.id);
    await testDb.teacher.update({
      where: { id: teacherId },
      data: { area: "MATHEMATICS", stage: "HIGH_SCHOOL" },
    });
    const roundId = await openedRound(context);

    await testDb.teacher.update({ where: { id: teacherId }, data: { area: "COMPUTING" } });

    expect(await invitationOf(roundId, teacherId)).toMatchObject({
      area: "MATHEMATICS",
      stage: "HIGH_SCHOOL",
    });
  });

  it("encerra sozinha quando o prazo passa e pode ser prorrogada", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);
    await testDb.round.update({
      where: { id: roundId },
      data: { closesAt: new Date(Date.now() - 1000) },
    });

    expect((await getRoundDetail(context.schoolId, roundId))?.effectiveStatus).toBe("CLOSED");

    await extendRound(context.schoolId, context.userId, roundId, FUTURE);

    expect((await getRoundDetail(context.schoolId, roundId))?.effectiveStatus).toBe("OPEN");
  });

  it("encerrar à mão pode ser desfeito prorrogando", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);

    await closeRound(context.schoolId, context.userId, roundId);
    expect((await getRoundDetail(context.schoolId, roundId))?.effectiveStatus).toBe("CLOSED");

    await extendRound(context.schoolId, context.userId, roundId, FUTURE);
    expect((await getRoundDetail(context.schoolId, roundId))?.effectiveStatus).toBe("OPEN");
  });

  it("não exclui rodada já aberta", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);

    await expect(deleteDraftRound(context.schoolId, roundId)).rejects.toThrow("não encontrada");
  });
});

describe("envio dos convites", () => {
  it("envia em lotes até acabar, com o conteúdo da escola", async () => {
    const context = await setup(7);
    const roundId = await openedRound(context, { inviteMessage: "Contamos com você!" });

    const first = await processRoundEmails(context.schoolId, roundId);
    expect(first).toMatchObject({ processed: 5, remaining: 2 });

    await drainQueue(context.schoolId, roundId);

    const emails = readEmails();
    expect(emails).toHaveLength(7);
    expect(emails[0]?.text).toContain("Escola A");
    expect(emails[0]?.text).toContain("Contamos com você!");
    expect(emails[0]).toMatchObject({
      senderName: "Escola A via TPACK",
      replyTo: context.userEmail,
    });

    const detail = await getRoundDetail(context.schoolId, roundId);
    expect(detail?.pendingEmails).toBe(0);
    expect(detail?.invitations.every((row) => row.deliveryStatus === "SENT")).toBe(true);
  });

  it("não guarda o link do professor na fila", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);

    const rows = await testDb.emailOutbox.findMany();

    expect(JSON.stringify(rows)).not.toContain("/q/");
    expect(linkFor(String(context.teachers[0]?.email))).toContain("/q/");
  });

  it("envios simultâneos não duplicam e-mails", async () => {
    const context = await setup(4);
    const roundId = await openedRound(context);

    await Promise.all([
      processRoundEmails(context.schoolId, roundId),
      processRoundEmails(context.schoolId, roundId),
      processRoundEmails(context.schoolId, roundId),
    ]);

    expect(readEmails()).toHaveLength(4);
  });
});

describe("envio com a rodada encerrada", () => {
  async function pendingRound() {
    const context = await setup(2);
    return { ...context, roundId: await openedRound(context) };
  }

  it("não envia convites depois do encerramento e retoma se a rodada for reaberta", async () => {
    const { schoolId, userId, roundId } = await pendingRound();
    await closeRound(schoolId, userId, roundId);

    expect(await processRoundEmails(schoolId, roundId)).toEqual({
      processed: 0,
      remaining: 0,
      failed: 0,
    });
    expect(readEmails()).toHaveLength(0);
    expect((await getRoundDetail(schoolId, roundId))?.pendingEmails).toBe(0);

    await extendRound(schoolId, userId, roundId, parseDeadline("2030-03-15") as Date);
    expect((await getRoundDetail(schoolId, roundId))?.pendingEmails).toBe(2);
    await drainQueue(schoolId, roundId);

    expect(readEmails()).toHaveLength(2);
    // O e-mail traz o prazo novo, e não o do momento em que entrou na fila.
    expect(readEmails()[0]?.text).toContain("15 de março de 2030");
  });

  it("também para quando o prazo passa sozinho", async () => {
    const { schoolId, roundId } = await pendingRound();
    await testDb.round.update({
      where: { id: roundId },
      data: { closesAt: new Date(Date.now() - 1000) },
    });

    expect(await processRoundEmails(schoolId, roundId)).toMatchObject({ processed: 0 });
    expect(readEmails()).toHaveLength(0);
  });

  it("não envia se a rodada encerrar depois de o lote ser escolhido", async () => {
    const { schoolId, userId, roundId } = await pendingRound();
    const [email] = await testDb.emailOutbox.findMany();
    await closeRound(schoolId, userId, roundId);

    await deliverEmail(String(email?.id));

    expect(readEmails()).toHaveLength(0);
    expect(
      await testDb.emailOutbox.findUniqueOrThrow({ where: { id: String(email?.id) } }),
    ).toMatchObject({ status: "PENDING", attempts: 0 });
  });

  it("não envia se a escola for suspensa, e retoma quando ela volta", async () => {
    const { schoolId, roundId } = await pendingRound();
    const [email] = await testDb.emailOutbox.findMany();
    await testDb.school.update({ where: { id: schoolId }, data: { status: "SUSPENDED" } });

    await deliverEmail(String(email?.id));
    expect(readEmails()).toHaveLength(0);

    await testDb.school.update({ where: { id: schoolId }, data: { status: "APPROVED" } });
    await processRoundEmails(schoolId, roundId);
    expect(readEmails().length).toBeGreaterThan(0);
  });
});

describe("link do professor", () => {
  async function linkContext() {
    const context = await setup(1);
    const teacher = context.teachers[0];
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    const invitation = await invitationOf(roundId, String(teacher?.id));
    return {
      ...context,
      roundId,
      invitation,
      email: String(teacher?.email),
      token: tokenOf(linkFor(String(teacher?.email))),
    };
  }

  it("abre o convite certo", async () => {
    const { token, invitation } = await linkContext();

    expect(await resolveInvitationLink(token)).toMatchObject({
      state: "available",
      invitationId: invitation.id,
      schoolName: "Escola A",
    });
  });

  it.each(["", "falso", "abc.def"])("recusa o link falso %j", async (token) => {
    expect(await resolveInvitationLink(token)).toEqual({ state: "invalid" });
  });

  it("recusa assinatura de outro convite", async () => {
    const { token } = await linkContext();
    const signature = token.split(".")[1];
    const other = await testDb.invitation.create({
      data: {
        roundId: (await testDb.round.findFirstOrThrow()).id,
        schoolId: (await testDb.round.findFirstOrThrow()).schoolId,
      },
    });

    expect(await resolveInvitationLink(`${other.id}.${signature}`)).toEqual({ state: "invalid" });
  });

  it("o reenvio invalida o link anterior e informa que foi substituído", async () => {
    const { schoolId, userId, invitation, email, token } = await linkContext();

    await resendInvitation(schoolId, userId, invitation.id);
    const newToken = tokenOf(linkFor(email));

    expect(newToken).not.toBe(token);
    expect(await resolveInvitationLink(token)).toEqual({ state: "replaced" });
    expect((await resolveInvitationLink(newToken)).state).toBe("available");
  });

  it("o reenvio preserva o progresso", async () => {
    const { schoolId, userId, invitation } = await linkContext();
    const draft = await testDb.submission.create({ data: { invitationId: invitation.id } });

    await resendInvitation(schoolId, userId, invitation.id);

    expect(await testDb.submission.findUnique({ where: { id: draft.id } })).not.toBeNull();
  });

  it("o lembrete mantém o mesmo link", async () => {
    const { schoolId, userId, roundId, email, token } = await linkContext();

    await remindPendingTeachers(schoolId, userId, roundId);
    await drainQueue(schoolId, roundId);

    expect(tokenOf(linkFor(email))).toBe(token);
    expect((await resolveInvitationLink(token)).state).toBe("available");
  });

  it("deixa de valer com a rodada encerrada", async () => {
    const { schoolId, userId, roundId, token } = await linkContext();

    await closeRound(schoolId, userId, roundId);

    expect(await resolveInvitationLink(token)).toEqual({ state: "closed", schoolName: "Escola A" });
  });

  it("deixa de valer para convite cancelado", async () => {
    const { schoolId, userId, invitation, token } = await linkContext();

    await cancelInvitation(schoolId, userId, invitation.id);

    expect(await resolveInvitationLink(token)).toEqual({ state: "cancelled" });
  });

  it("informa quando a resposta já foi enviada", async () => {
    const { invitation, token } = await linkContext();

    await answer(invitation.id);

    expect(await resolveInvitationLink(token)).toEqual({
      state: "submitted",
      schoolName: "Escola A",
    });
  });
});

describe("reenvio a quem já respondeu", () => {
  it("abre um novo preenchimento, mantendo a resposta anterior", async () => {
    const context = await setup(1);
    const teacher = context.teachers[0];
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    const invitation = await invitationOf(roundId, String(teacher?.id));
    const submission = await answer(invitation.id);

    await resendInvitation(context.schoolId, context.userId, invitation.id);

    const detail = await getRoundDetail(context.schoolId, roundId);
    expect(detail?.invitations[0]?.response).toBe("REOPENED");
    expect(detail?.answered).toBe(1);
    expect(
      (await testDb.submission.findUniqueOrThrow({ where: { id: submission.id } })).status,
    ).toBe("SUBMITTED");
    expect((await resolveInvitationLink(tokenOf(linkFor(String(teacher?.email))))).state).toBe(
      "available",
    );
  });
});

describe("participantes de uma rodada aberta", () => {
  it("adiciona e envia só para quem entrou", async () => {
    const context = await setup(3);
    const [first, second, third] = context.teachers;
    const roundId = await saveDraftRound(
      context.schoolId,
      context.userId,
      input([String(first?.id)]),
    );
    await openRound(context.schoolId, context.userId, roundId);
    await drainQueue(context.schoolId, roundId);
    clearEmails();

    const added = await addTeachersToRound(context.schoolId, context.userId, roundId, [
      String(first?.id),
      String(second?.id),
      String(third?.id),
    ]);
    await drainQueue(context.schoolId, roundId);

    expect(added).toBe(2);
    expect(
      readEmails()
        .map((email) => email.to)
        .sort(),
    ).toEqual([second?.email, third?.email].sort());
  });

  it("cancelar tira da taxa de resposta e não envia o e-mail pendente", async () => {
    const context = await setup(2);
    const [cancelled, kept] = context.teachers;
    const roundId = await openedRound(context);
    const invitation = await invitationOf(roundId, String(cancelled?.id));

    await cancelInvitation(context.schoolId, context.userId, invitation.id);
    await drainQueue(context.schoolId, roundId);

    expect(readEmails().map((email) => email.to)).toEqual([kept?.email]);
    expect((await getRoundDetail(context.schoolId, roundId))?.invited).toBe(1);
  });

  it("não cancela quem já respondeu", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);
    const invitation = await invitationOf(roundId, String(context.teachers[0]?.id));
    await answer(invitation.id);

    await expect(cancelInvitation(context.schoolId, context.userId, invitation.id)).rejects.toThrow(
      "já respondeu",
    );
  });

  it("adicionar de novo reativa o convite cancelado com um novo link", async () => {
    const context = await setup(1);
    const teacher = context.teachers[0];
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    const oldToken = tokenOf(linkFor(String(teacher?.email)));
    const invitation = await invitationOf(roundId, String(teacher?.id));
    await cancelInvitation(context.schoolId, context.userId, invitation.id);

    await addTeachersToRound(context.schoolId, context.userId, roundId, [String(teacher?.id)]);
    await drainQueue(context.schoolId, roundId);

    expect(await resolveInvitationLink(oldToken)).toEqual({ state: "replaced" });
    expect((await resolveInvitationLink(tokenOf(linkFor(String(teacher?.email))))).state).toBe(
      "available",
    );
  });

  it("não altera rodada encerrada", async () => {
    const context = await setup(2);
    const [first, second] = context.teachers;
    const roundId = await saveDraftRound(
      context.schoolId,
      context.userId,
      input([String(first?.id)]),
    );
    await openRound(context.schoolId, context.userId, roundId);
    await closeRound(context.schoolId, context.userId, roundId);
    const invitation = await invitationOf(roundId, String(first?.id));

    await expect(
      addTeachersToRound(context.schoolId, context.userId, roundId, [String(second?.id)]),
    ).rejects.toThrow("encerrada");
    await expect(resendInvitation(context.schoolId, context.userId, invitation.id)).rejects.toThrow(
      "encerrada",
    );
    await expect(remindPendingTeachers(context.schoolId, context.userId, roundId)).rejects.toThrow(
      "encerrada",
    );
  });
});

describe("lembretes", () => {
  it("vão só para quem não respondeu e registram a data", async () => {
    const context = await setup(3);
    const [answered, inProgress, untouched] = context.teachers;
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    await answer((await invitationOf(roundId, String(answered?.id))).id);
    await testDb.submission.create({
      data: { invitationId: (await invitationOf(roundId, String(inProgress?.id))).id },
    });
    clearEmails();

    const count = await remindPendingTeachers(context.schoolId, context.userId, roundId);
    await drainQueue(context.schoolId, roundId);

    expect(count).toBe(2);
    expect(
      readEmails()
        .map((email) => email.to)
        .sort(),
    ).toEqual([inProgress?.email, untouched?.email].sort());
    expect(readEmails()[0]?.subject).toContain("Lembrete");
    expect((await getRoundDetail(context.schoolId, roundId))?.lastReminderAt).not.toBeNull();
    const row = await invitationOf(roundId, String(untouched?.id));
    expect(row.lastReminderAt).not.toBeNull();
  });

  it("não envia para arquivados nem cancelados", async () => {
    const context = await setup(3);
    const [archived, cancelled, kept] = context.teachers;
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    await archiveTeacher(context.schoolId, context.userId, String(archived?.id));
    await cancelInvitation(
      context.schoolId,
      context.userId,
      (await invitationOf(roundId, String(cancelled?.id))).id,
    );
    clearEmails();

    await remindPendingTeachers(context.schoolId, context.userId, roundId);
    await drainQueue(context.schoolId, roundId);

    expect(readEmails().map((email) => email.to)).toEqual([kept?.email]);
  });

  it("não permite outro lembrete em menos de uma hora", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);

    await remindPendingTeachers(context.schoolId, context.userId, roundId);

    await expect(remindPendingTeachers(context.schoolId, context.userId, roundId)).rejects.toThrow(
      "menos de uma hora",
    );
  });

  it("avisa quando todos já responderam", async () => {
    const context = await setup(1);
    const roundId = await openedRound(context);
    await answer((await invitationOf(roundId, String(context.teachers[0]?.id))).id);

    await expect(remindPendingTeachers(context.schoolId, context.userId, roundId)).rejects.toThrow(
      "já responderam",
    );
  });
});

describe("repetir rodada", () => {
  it("aproveita mensagem, lembretes e quem continua ativo, sem gravar nada", async () => {
    const context = await setup(4);
    const [kept, archived, cancelled, deleted] = context.teachers;
    const roundId = await openedRound(context, {
      title: "Início do ano",
      inviteMessage: "Contamos com você!",
      autoReminders: true,
    });
    await cancelInvitation(
      context.schoolId,
      context.userId,
      (await invitationOf(roundId, String(cancelled?.id))).id,
    );
    await answer((await invitationOf(roundId, String(deleted?.id))).id);
    for (const teacher of [archived, deleted]) {
      await archiveTeacher(context.schoolId, context.userId, String(teacher?.id));
    }
    await deleteTeacher(context.schoolId, context.userId, String(deleted?.id));

    expect(await getRoundToRepeat(context.schoolId, roundId)).toEqual({
      label: "Rodada 1 · Início do ano",
      inviteMessage: "Contamos com você!",
      autoReminders: true,
      teacherIds: [kept?.id],
      unavailableCount: 2,
    });
    expect(await testDb.round.count()).toBe(1);
  });

  it("não vale para rascunho nem para rodada de outra escola", async () => {
    const context = await setup(1);
    const other = await createManager();
    const roundId = await openedRound(context);
    const draftId = await saveDraftRound(context.schoolId, context.userId, input([]));

    expect(await getRoundToRepeat(other.school.id, roundId)).toBeNull();
    expect(await getRoundToRepeat(context.schoolId, draftId)).toBeNull();
  });
});

describe("contato da rodada", () => {
  it("passa para quem está na gestão quando a pessoa que criou sai dela", async () => {
    const context = await setup(1);
    await addManager(context.schoolId, { email: "nova-gestao@example.com" });
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    const token = tokenOf(linkFor(String(context.teachers[0]?.email)));
    const contact = async () => {
      const { view } = await loadSurvey(token);
      return view.state === "available" ? view.contactEmail : null;
    };

    expect(await contact()).toBe(context.userEmail);
    await testDb.schoolMember.delete({ where: { userId: context.userId } });
    expect(await contact()).toBe("nova-gestao@example.com");
  });
});

describe("taxa de resposta", () => {
  it("considera só convites não cancelados", async () => {
    const context = await setup(4);
    const [first, second, cancelled] = context.teachers;
    const roundId = await openedRound(context);
    await answer((await invitationOf(roundId, String(first?.id))).id);
    await answer((await invitationOf(roundId, String(second?.id))).id);
    await cancelInvitation(
      context.schoolId,
      context.userId,
      (await invitationOf(roundId, String(cancelled?.id))).id,
    );

    expect((await listRounds(context.schoolId))[0]).toMatchObject({
      invited: 3,
      answered: 2,
      responseRate: 67,
    });
  });
});

describe("exclusão definitiva de um professor com convites", () => {
  it("mantém a resposta anônima e apaga o que identifica a pessoa", async () => {
    const context = await setup(1);
    const teacher = context.teachers[0];
    await testDb.teacher.update({
      where: { id: String(teacher?.id) },
      data: { area: "MATHEMATICS", stage: "HIGH_SCHOOL" },
    });
    const roundId = await openedRound(context);
    await drainQueue(context.schoolId, roundId);
    const invitation = await invitationOf(roundId, String(teacher?.id));
    const submission = await answer(invitation.id);
    const oldToken = tokenOf(linkFor(String(teacher?.email)));

    await archiveTeacher(context.schoolId, context.userId, String(teacher?.id));
    await deleteTeacher(context.schoolId, context.userId, String(teacher?.id));

    const anonymized = await testDb.invitation.findUniqueOrThrow({ where: { id: invitation.id } });
    expect(anonymized).toMatchObject({ teacherId: null, area: null, stage: null });
    expect(await testDb.submission.count({ where: { id: submission.id } })).toBe(1);
    expect(await testDb.emailOutbox.count({ where: { recipient: teacher?.email } })).toBe(0);
    expect(await resolveInvitationLink(oldToken)).toEqual({ state: "cancelled" });

    const detail = await getRoundDetail(context.schoolId, roundId);
    expect(detail?.answered).toBe(1);
    expect(detail?.invitations[0]).toMatchObject({
      teacherName: "Professor excluído",
      teacherEmail: null,
    });
    expect(JSON.stringify(detail)).not.toContain(String(teacher?.email));
  });

  it("apaga convites sem resposta enviada, incluindo rascunhos", async () => {
    const context = await setup(1);
    const teacher = context.teachers[0];
    const roundId = await openedRound(context);
    const invitation = await invitationOf(roundId, String(teacher?.id));
    await testDb.submission.create({ data: { invitationId: invitation.id } });

    await archiveTeacher(context.schoolId, context.userId, String(teacher?.id));
    await deleteTeacher(context.schoolId, context.userId, String(teacher?.id));

    expect(await testDb.invitation.count()).toBe(0);
    expect(await testDb.submission.count()).toBe(0);
    expect(await testDb.emailOutbox.count()).toBe(0);
  });
});

describe("isolamento entre escolas", () => {
  async function foreignRound() {
    const owner = await setup(2);
    const roundId = await openedRound(owner);
    const invitation = await invitationOf(roundId, String(owner.teachers[0]?.id));
    const intruder = await setup(1);
    return { owner, roundId, invitation, intruder };
  }

  it("não lista nem lê rodada de outra escola", async () => {
    const { roundId, intruder } = await foreignRound();

    expect(await listRounds(intruder.schoolId)).toEqual([]);
    expect(await getRoundDetail(intruder.schoolId, roundId)).toBeNull();
  });

  it("não encerra, prorroga, lembra nem adiciona em rodada de outra escola", async () => {
    const { roundId, intruder, owner } = await foreignRound();
    const { schoolId, userId, teachers } = intruder;

    await expect(closeRound(schoolId, userId, roundId)).rejects.toThrow("não encontrada");
    await expect(extendRound(schoolId, userId, roundId, FUTURE)).rejects.toThrow("não encontrada");
    await expect(remindPendingTeachers(schoolId, userId, roundId)).rejects.toThrow(
      "não encontrada",
    );
    await expect(
      addTeachersToRound(schoolId, userId, roundId, [String(teachers[0]?.id)]),
    ).rejects.toThrow("não encontrada");

    expect((await getRoundDetail(owner.schoolId, roundId))?.effectiveStatus).toBe("OPEN");
  });

  it("não envia e-mails de outra escola", async () => {
    const { roundId, intruder } = await foreignRound();

    const progress = await processRoundEmails(intruder.schoolId, roundId);

    expect(progress.processed).toBe(0);
    expect(readEmails()).toHaveLength(0);
  });

  it("não cancela nem reenvia convite de outra escola", async () => {
    const { invitation, intruder, owner, roundId } = await foreignRound();
    const { schoolId, userId } = intruder;

    await expect(cancelInvitation(schoolId, userId, invitation.id)).rejects.toThrow(
      "não encontrado",
    );
    await expect(resendInvitation(schoolId, userId, invitation.id)).rejects.toThrow(
      "não encontrado",
    );

    const unchanged = await getRoundDetail(owner.schoolId, roundId);
    expect(unchanged?.invited).toBe(2);
  });

  it("não edita nem exclui rascunho de outra escola", async () => {
    const owner = await setup(1);
    const draft = await saveDraftRound(owner.schoolId, owner.userId, input([]));
    const intruder = await setup(1);

    await expect(
      saveDraftRound(intruder.schoolId, intruder.userId, input([]), draft),
    ).rejects.toThrow("não encontrada");
    await expect(deleteDraftRound(intruder.schoolId, draft)).rejects.toThrow("não encontrada");
  });

  it("ignora professores de outra escola ao montar a rodada", async () => {
    const owner = await setup(1);
    const intruder = await setup(1);

    const roundId = await saveDraftRound(
      intruder.schoolId,
      intruder.userId,
      input([String(owner.teachers[0]?.id), String(intruder.teachers[0]?.id)]),
    );

    const detail = await getRoundDetail(intruder.schoolId, roundId);
    expect(detail?.invitations.map((row) => row.teacherId)).toEqual([intruder.teachers[0]?.id]);
  });
});
