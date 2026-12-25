import { beforeEach, describe, expect, it } from "vitest";
import type { Prisma } from "@/generated/prisma/client";
import { createManager, createTeachers, resetDatabase, testDb } from "@tests/support/factories";
import { roundAnswersCsv, roundStatisticsCsv } from "./csv";
import { roundReportPdf, teacherHistoryPdf } from "./pdf";
import {
  compareRounds,
  getRoundAnswersTable,
  getRoundReport,
  getTeacherHistory,
  listComparableRounds,
} from "./service";

async function instrument() {
  return testDb.instrument.findUniqueOrThrow({
    where: { key: "tpack-xs-v1" },
    include: {
      sections: {
        orderBy: { position: "asc" },
        include: { questions: { orderBy: { position: "asc" } } },
      },
    },
  });
}

type Instrument = Awaited<ReturnType<typeof instrument>>;

async function openRound(schoolId: string, instrumentId: string, number: number) {
  return testDb.round.create({
    data: {
      schoolId,
      instrumentId,
      number,
      status: "OPEN",
      openedAt: new Date(),
      closesAt: new Date(Date.now() + 86_400_000),
    },
  });
}

/** Responde com o mesmo valor em todas as questões de escala, ou com um valor por seção. */
async function answer(
  inst: Instrument,
  invitationId: string,
  value: number | Record<string, number>,
  status: "SUBMITTED" | "SUPERSEDED" | "DRAFT" = "SUBMITTED",
  comment?: string,
) {
  const submission = await testDb.submission.create({
    data: {
      invitationId,
      status,
      submittedAt: status === "DRAFT" ? null : new Date(),
      consentAt: new Date(),
    },
  });
  const data = inst.sections.flatMap((section) =>
    section.questions.flatMap((question): Prisma.AnswerCreateManyInput[] => {
      if (question.type === "TEXT") {
        return comment
          ? [{ submissionId: submission.id, questionId: question.id, textValue: comment }]
          : [];
      }
      const scale = typeof value === "number" ? value : (value[section.key] ?? 3);
      return [
        { submissionId: submission.id, questionId: question.id, scaleValue: scale.toFixed(1) },
      ];
    }),
  );
  await testDb.answer.createMany({ data });
  return submission;
}

async function setup(teacherCount = 2) {
  const inst = await instrument();
  const { user, school } = await createManager({ schoolName: "Escola A" });
  const teachers = await createTeachers(school.id, teacherCount);
  const round = await openRound(school.id, inst.id, 1);
  const invitations = await Promise.all(
    teachers.map((teacher) =>
      testDb.invitation.create({
        data: { roundId: round.id, schoolId: school.id, teacherId: teacher.id },
      }),
    ),
  );
  return { inst, user, school, teachers, round, invitations };
}

function pk(report: Awaited<ReturnType<typeof getRoundReport>>) {
  return report?.sections.find((section) => section.key === "PK");
}

beforeEach(resetDatabase);

describe("relatório da rodada", () => {
  it("calcula por questão e por construto, com a taxa de resposta", async () => {
    const { inst, school, round, invitations } = await setup(3);
    await answer(inst, String(invitations[0]?.id), 3.0);
    await answer(inst, String(invitations[1]?.id), 3.2);

    const report = await getRoundReport(school.id, round.id);

    expect(report).toMatchObject({ invited: 3, answered: 2, responseRate: 67, filteredCount: 2 });
    const firstQuestion = pk(report)?.questions[0]?.statistics;
    expect(firstQuestion).toMatchObject({ n: 2, median: 3.1, modes: [3, 3.2] });
    expect(firstQuestion?.mean).toBeCloseTo(3.1, 10);
    expect(firstQuestion?.standardDeviation).toBeCloseTo(0.1, 10);
    expect(pk(report)?.construct?.mean).toBeCloseTo(3.1, 10);
    expect(pk(report)?.questions[0]?.readings).toHaveLength(6);
  });

  it("a nota do construto é a média das 4 questões de cada professor", async () => {
    const { inst, school, round, invitations } = await setup(1);
    const submission = await answer(inst, String(invitations[0]?.id), 3);
    const [first, second] = inst.sections[0]?.questions ?? [];
    await testDb.answer.updateMany({
      where: { submissionId: submission.id, questionId: first?.id },
      data: { scaleValue: "5.0" },
    });
    await testDb.answer.updateMany({
      where: { submissionId: submission.id, questionId: second?.id },
      data: { scaleValue: "1.0" },
    });

    const report = await getRoundReport(school.id, round.id);

    // (5 + 1 + 3 + 3) / 4
    expect(pk(report)?.construct?.mean).toBe(3);
  });

  it("não arredonda a nota do professor antes de calcular o construto", async () => {
    const { inst, school, round, invitations } = await setup(1);
    const submission = await answer(inst, String(invitations[0]?.id), 3.5);
    await testDb.answer.updateMany({
      where: { submissionId: submission.id, questionId: inst.sections[0]?.questions[0]?.id },
      data: { scaleValue: "3.4" },
    });

    const report = await getRoundReport(school.id, round.id);

    // (3,4 + 3,5 + 3,5 + 3,5) / 4 fica abaixo do limite de 3,5.
    expect(pk(report)?.construct).toMatchObject({ mean: 3.475, standardDeviation: 0 });
  });

  it("separa TDIC dos construtos e lista os comentários", async () => {
    const { inst, school, round, invitations } = await setup(1);
    await answer(
      inst,
      String(invitations[0]?.id),
      { TDIC: 4.5 },
      "SUBMITTED",
      "Ótimo questionário",
    );

    const report = await getRoundReport(school.id, round.id);

    const tdic = report?.sections.find((section) => section.key === "TDIC");
    expect(tdic?.kind).toBe("COMPLEMENTARY");
    expect(tdic?.questions).toHaveLength(3);
    expect(tdic?.questions[0]?.statistics?.mean).toBe(4.5);
    expect(report?.sections.some((section) => section.kind === "CLOSING")).toBe(false);
    expect(report?.comments).toEqual(["Ótimo questionário"]);
  });

  it("ignora rascunhos e respostas substituídas", async () => {
    const { inst, school, round, invitations } = await setup(2);
    await answer(inst, String(invitations[0]?.id), 1.0, "SUPERSEDED");
    await answer(inst, String(invitations[0]?.id), 4.0, "SUBMITTED");
    await answer(inst, String(invitations[1]?.id), 1.0, "DRAFT");

    const report = await getRoundReport(school.id, round.id);

    expect(report).toMatchObject({ answered: 1, filteredCount: 1 });
    expect(pk(report)?.questions[0]?.statistics?.mean).toBe(4);
  });

  it("mantém respostas anônimas de professores excluídos", async () => {
    const { inst, school, round, invitations } = await setup(1);
    await answer(inst, String(invitations[0]?.id), 2.5);
    await testDb.invitation.update({
      where: { id: invitations[0]?.id },
      data: { teacherId: null },
    });

    const report = await getRoundReport(school.id, round.id);

    expect(report?.answered).toBe(1);
    expect(pk(report)?.questions[0]?.statistics?.mean).toBe(2.5);
  });

  it("filtra por área e etapa, com a contagem visível e só opções existentes", async () => {
    const { inst, school, round, invitations } = await setup(3);
    const [math, mathHigh, other] = invitations;
    await testDb.invitation.update({ where: { id: math?.id }, data: { area: "MATHEMATICS" } });
    await testDb.invitation.update({
      where: { id: mathHigh?.id },
      data: { area: "MATHEMATICS", stage: "HIGH_SCHOOL" },
    });
    await answer(inst, String(math?.id), 2);
    await answer(inst, String(mathHigh?.id), 4);
    await answer(inst, String(other?.id), 5);

    const byArea = await getRoundReport(school.id, round.id, { area: "MATHEMATICS" });
    const byBoth = await getRoundReport(school.id, round.id, {
      area: "MATHEMATICS",
      stage: "HIGH_SCHOOL",
    });

    expect(byArea).toMatchObject({ answered: 3, filteredCount: 2 });
    expect(pk(byArea)?.questions[0]?.statistics?.mean).toBe(3);
    expect(byBoth?.filteredCount).toBe(1);
    expect(byArea?.filters.areaOptions).toEqual([{ value: "MATHEMATICS", label: "Matemática" }]);
    expect(byArea?.filters.stageOptions).toEqual([{ value: "HIGH_SCHOOL", label: "Ensino Médio" }]);
  });

  it("aponta maior e menor média e onde o grupo diverge", async () => {
    const { inst, school, round, invitations } = await setup(2);
    await answer(inst, String(invitations[0]?.id), { TK: 5, TPACK: 1, CK: 2 });
    await answer(inst, String(invitations[1]?.id), { TK: 5, TPACK: 1.2, CK: 5 });

    const report = await getRoundReport(school.id, round.id);

    expect(report?.summary).toEqual([
      "Maior média: Conhecimento em tecnologia (5,00).",
      "Menor média: Conhecimento pedagógico tecnológico do conteúdo (1,10).",
      "Maior divergência entre os professores: Conhecimento de conteúdo (desvio padrão de 1,50).",
    ]);
  });

  it("cita todos os construtos empatados na maior e na menor média", async () => {
    const { inst, school, round, invitations } = await setup(2);
    const scores = { PK: 5, CK: 5, TK: 5, PCK: 2, TPK: 2 };
    await answer(inst, String(invitations[0]?.id), scores);
    await answer(inst, String(invitations[1]?.id), { ...scores, TPACK: 4 });

    const report = await getRoundReport(school.id, round.id);

    expect(report?.summary).toEqual([
      "Maior média: Conhecimento pedagógico, Conhecimento de conteúdo e Conhecimento em tecnologia (5,00).",
      "Menor média: Conhecimento pedagógico do conteúdo e Conhecimento pedagógico tecnológico (2,00).",
      "Maior divergência entre os professores: Conhecimento pedagógico tecnológico do conteúdo (desvio padrão de 0,50).",
    ]);
  });

  it("não aponta divergência entre professores com uma só resposta", async () => {
    const { inst, school, round, invitations } = await setup(1);
    await answer(inst, String(invitations[0]?.id), { TK: 5, TPACK: 1 });

    const report = await getRoundReport(school.id, round.id);

    expect(report?.summary).toEqual([
      "Maior média: Conhecimento em tecnologia (5,00).",
      "Menor média: Conhecimento pedagógico tecnológico do conteúdo (1,00).",
    ]);
  });

  it("com todos os construtos iguais, não separa maior e menor média", async () => {
    const { inst, school, round, invitations } = await setup(2);
    await answer(inst, String(invitations[0]?.id), 3.7);
    await answer(inst, String(invitations[1]?.id), 3.7);

    const report = await getRoundReport(school.id, round.id);

    expect(report?.summary).toEqual(["Todos os construtos têm a mesma média (3,70)."]);
  });

  it("com a mesma divergência em todos os construtos, não cita um por um", async () => {
    const { inst, school, round, invitations } = await setup(2);
    await answer(inst, String(invitations[0]?.id), 3);
    await answer(inst, String(invitations[1]?.id), 4);

    const report = await getRoundReport(school.id, round.id);

    expect(report?.summary).toEqual([
      "Todos os construtos têm a mesma média (3,50).",
      "A divergência entre os professores é a mesma em todos os construtos (desvio padrão de 0,50).",
    ]);
  });

  it("usa no TCK o nome do artigo, sem mudar o título do questionário", async () => {
    const { inst, school, round, invitations } = await setup(1);
    await answer(inst, String(invitations[0]?.id), 3);

    const report = await getRoundReport(school.id, round.id);

    const tck = report?.sections.find((section) => section.key === "TCK");
    expect(tck?.title).toBe("Conhecimento tecnológico do conteúdo");
    expect(inst.sections.find((section) => section.key === "TCK")?.title).toBe(
      "Conhecimento do conteúdo tecnológico",
    );
  });

  it("sem respostas, mostra as questões sem estatística", async () => {
    const { school, round } = await setup(1);

    const report = await getRoundReport(school.id, round.id);

    expect(report?.answered).toBe(0);
    expect(pk(report)?.questions[0]?.statistics).toBeNull();
    expect(report?.summary).toEqual([]);
  });

  it("não lê rodada de outra escola nem rascunho", async () => {
    const { round, inst } = await setup(1);
    const other = await createManager();
    const draft = await testDb.round.create({
      data: {
        schoolId: other.school.id,
        instrumentId: inst.id,
        closesAt: new Date(Date.now() + 86_400_000),
      },
    });

    expect(await getRoundReport(other.school.id, round.id)).toBeNull();
    expect(await getRoundReport(other.school.id, draft.id)).toBeNull();
    expect(await getRoundAnswersTable(other.school.id, round.id)).toBeNull();
  });
});

describe("exportações", () => {
  it("o CSV de estatísticas segue a ordem das dimensões, com vírgula decimal", async () => {
    const { inst, school, round, invitations } = await setup(2);
    await answer(inst, String(invitations[0]?.id), 3.0);
    await answer(inst, String(invitations[1]?.id), 3.2);
    const report = await getRoundReport(school.id, round.id);

    const csv = roundStatisticsCsv(report as NonNullable<typeof report>);

    const lines = csv.split("\r\n");
    expect(lines[0]).toBe(
      "﻿Dimensão;Questão;Respostas;Média;Desvio padrão;Mediana;Moda;Amplitude;CV (%)",
    );
    expect(lines[1]).toContain("Conhecimento pedagógico;Posso adaptar minha abordagem");
    expect(lines[1]).toContain(";2;3,10;0,10;3,10;3,00 e 3,20;0,20;3,23");
  });

  it("o CSV de respostas tem uma linha por professor, sem fórmulas", async () => {
    const { inst, school, round, invitations, teachers } = await setup(1);
    await testDb.teacher.update({
      where: { id: teachers[0]?.id },
      data: { name: "=Professora" },
    });
    await answer(inst, String(invitations[0]?.id), 3.7, "SUBMITTED", "@comentário");

    const table = await getRoundAnswersTable(school.id, round.id);
    const csv = roundAnswersCsv(table as NonNullable<typeof table>);

    const [header, row] = csv.split("\r\n");
    expect(header).toContain("PK1 - Posso adaptar");
    expect(header?.split(";")).toHaveLength(5 + 32);
    expect(row).toMatch(/^'=Professora;/);
    expect(row).toContain(";3,7;");
    expect(row).toContain("'@comentário");
  });

  it("gera os PDFs da rodada e do professor, legíveis mesmo com emoji no comentário", async () => {
    const { inst, school, round, invitations, teachers } = await setup(1);
    await answer(inst, String(invitations[0]?.id), 3.7, "SUBMITTED", "Comentário");
    const report = await getRoundReport(school.id, round.id);
    const history = await getTeacherHistory(school.id, String(teachers[0]?.id));

    if (!report || !history) throw new Error("Sem relatório");
    // O emoji entra só aqui, porque o banco embutido no Windows não o aceita.
    report.comments = ["Gostei → muito 👏"];
    history.teacher.name = "Ana ⭐ Lima";
    const closing = history.rounds[0]?.current?.sections.at(-1);
    if (closing?.answers[0]) closing.answers[0].value = "Gostei → muito 👏";

    const roundPdf = Buffer.from(roundReportPdf(report, null));
    const teacherPdf = Buffer.from(teacherHistoryPdf(history));

    expect(roundPdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(roundPdf.toString("latin1")).toContain("Relat");
    expect(teacherPdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(roundPdf.toString("latin1")).toContain("(- Gostei -> muito [emoji]) Tj");
    expect(teacherPdf.toString("latin1")).toContain("(Ana [emoji] Lima) Tj");
    // Na tabela, a coluna estreita quebra o comentário em linhas.
    expect(teacherPdf.toString("latin1")).toContain("(Gostei -> muito");
  });
});

describe("comparação entre rodadas", () => {
  it("mostra as notas lado a lado, com a diferença da última para a primeira", async () => {
    const { inst, school, round, invitations, teachers } = await setup(1);
    await answer(inst, String(invitations[0]?.id), 3.0);
    const second = await openRound(school.id, inst.id, 2);
    const invitation = await testDb.invitation.create({
      data: { roundId: second.id, schoolId: school.id, teacherId: String(teachers[0]?.id) },
    });
    await answer(inst, invitation.id, 3.6);

    const comparison = await compareRounds(school.id, [second.id, round.id]);

    expect(comparison.rounds.map((item) => item.label)).toEqual(["Rodada 1", "Rodada 2"]);
    const construct = comparison.constructs.find((item) => item.key === "PK");
    expect(construct?.values).toEqual([3, 3.6]);
    expect(construct?.difference).toBeCloseTo(0.6, 10);
    expect(comparison.constructs).toHaveLength(7);
  });

  it("lista só rodadas com respostas e ignora rodadas de outra escola", async () => {
    const { inst, school, round, invitations } = await setup(1);
    await answer(inst, String(invitations[0]?.id), 3.0);
    await openRound(school.id, inst.id, 2);
    const other = await setup(1);
    await answer(other.inst, String(other.invitations[0]?.id), 5);

    expect((await listComparableRounds(school.id)).map((item) => item.id)).toEqual([round.id]);
    const comparison = await compareRounds(school.id, [round.id, other.round.id]);
    expect(comparison.rounds.map((item) => item.id)).toEqual([round.id]);
  });
});

describe("histórico do professor", () => {
  it("mostra as rodadas, as notas por construto e a resposta substituída", async () => {
    const { inst, school, invitations, teachers } = await setup(1);
    await answer(inst, String(invitations[0]?.id), 2.0, "SUPERSEDED");
    await answer(inst, String(invitations[0]?.id), 4.0, "SUBMITTED", "Novo comentário");

    const history = await getTeacherHistory(school.id, String(teachers[0]?.id));

    const [round] = history?.rounds ?? [];
    expect(round?.response).toBe("SUBMITTED");
    expect(round?.current?.sections.find((section) => section.key === "PK")?.score).toBe(4);
    expect(round?.previous).toHaveLength(1);
    expect(round?.previous[0]?.sections[0]?.score).toBe(2);
    const closing = round?.current?.sections.find((section) => section.kind === "CLOSING");
    expect(closing?.answers[0]?.value).toBe("Novo comentário");
  });

  it("inclui rodadas sem resposta, com a situação", async () => {
    const { school, teachers } = await setup(1);

    const history = await getTeacherHistory(school.id, String(teachers[0]?.id));

    expect(history?.rounds[0]).toMatchObject({ response: "NOT_STARTED", current: null });
  });

  it("não lê professor de outra escola", async () => {
    const { teachers } = await setup(1);
    const other = await createManager();

    expect(await getTeacherHistory(other.school.id, String(teachers[0]?.id))).toBeNull();
  });
});
