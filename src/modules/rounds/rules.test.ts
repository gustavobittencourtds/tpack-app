import { describe, expect, it } from "vitest";
import { deadlineSchema, parseDeadline, roundSchema, toDateInputValue } from "./schemas";
import { effectiveRoundStatus, responseStatus, roundLabel } from "./status";

describe("prazo da rodada", () => {
  it("vale até o fim do dia no horário de Brasília", () => {
    expect(parseDeadline("2030-03-15")?.toISOString()).toBe("2030-03-16T02:59:59.000Z");
  });

  it.each(["", "15/03/2030", "2030-02-31", "2030-13-01", "abc"])("recusa %j", (value) => {
    expect(parseDeadline(value)).toBeNull();
  });

  it("converte de volta para o formato do campo, sem mudar de dia", () => {
    const deadline = parseDeadline("2030-03-15");

    expect(toDateInputValue(deadline as Date)).toBe("2030-03-15");
  });

  it("recusa data passada e data distante demais", () => {
    expect(deadlineSchema.safeParse("2020-01-01").success).toBe(false);
    expect(deadlineSchema.safeParse("2099-01-01").success).toBe(false);
  });

  it("aceita o dia de hoje, que ainda não terminou", () => {
    expect(deadlineSchema.safeParse(toDateInputValue(new Date())).success).toBe(true);
  });
});

describe("formulário da rodada", () => {
  const valid = {
    title: "",
    closesAt: toDateInputValue(new Date(Date.now() + 86_400_000)),
    inviteMessage: "  ",
    teacherIds: ["a"],
    autoReminders: true,
  };

  it("transforma textos vazios em nulos", () => {
    const parsed = roundSchema.parse(valid);

    expect(parsed.title).toBeNull();
    expect(parsed.inviteMessage).toBeNull();
  });

  it("recusa quebra de linha no título, mas aceita na mensagem", () => {
    expect(roundSchema.safeParse({ ...valid, title: "a\nb" }).success).toBe(false);
    expect(roundSchema.safeParse({ ...valid, inviteMessage: "a\nb" }).success).toBe(true);
  });
});

describe("situação da rodada", () => {
  const now = new Date("2030-01-10T12:00:00Z");
  const past = new Date("2030-01-10T11:59:59Z");
  const future = new Date("2030-01-11T00:00:00Z");

  it("conta como encerrada quando o prazo passa, sem depender de tarefa agendada", () => {
    expect(effectiveRoundStatus({ status: "OPEN", closesAt: past }, now)).toBe("CLOSED");
    expect(effectiveRoundStatus({ status: "OPEN", closesAt: future }, now)).toBe("OPEN");
  });

  it("não altera rascunhos nem rodadas encerradas", () => {
    expect(effectiveRoundStatus({ status: "DRAFT", closesAt: past }, now)).toBe("DRAFT");
    expect(effectiveRoundStatus({ status: "CLOSED", closesAt: future }, now)).toBe("CLOSED");
  });

  it("monta o nome com número e título", () => {
    expect(roundLabel({ number: 6, title: "Início do semestre" })).toBe(
      "Rodada 6 · Início do semestre",
    );
    expect(roundLabel({ number: 6, title: null })).toBe("Rodada 6");
    expect(roundLabel({ number: null, title: null })).toBe("Rascunho");
  });
});

describe("situação da resposta", () => {
  const base = { cancelledAt: null, reopenedAt: null, submissions: [] };
  const date = new Date();

  it.each([
    [{ ...base }, "NOT_STARTED"],
    [{ ...base, submissions: [{ status: "DRAFT" as const }] }, "IN_PROGRESS"],
    [{ ...base, submissions: [{ status: "SUBMITTED" as const }] }, "SUBMITTED"],
    [{ ...base, reopenedAt: date, submissions: [{ status: "SUBMITTED" as const }] }, "REOPENED"],
    [
      {
        ...base,
        submissions: [{ status: "SUPERSEDED" as const }, { status: "SUBMITTED" as const }],
      },
      "SUBMITTED",
    ],
    [{ ...base, cancelledAt: date, submissions: [{ status: "DRAFT" as const }] }, "CANCELLED"],
  ])("%j", (invitation, expected) => {
    expect(responseStatus(invitation)).toBe(expected);
  });
});
