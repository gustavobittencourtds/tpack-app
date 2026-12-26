import { describe, expect, it } from "vitest";
import { parseRoundTab, questionHref, roundTabHref } from "./tabs";

describe("abas da rodada", () => {
  it("sem aba na URL, abre o resumo; antes da primeira resposta, os professores", () => {
    expect(parseRoundTab(undefined, 3)).toBe("resumo");
    expect(parseRoundTab(undefined, 0)).toBe("professores");
  });

  it("aceita só abas conhecidas", () => {
    expect(parseRoundTab("questoes", 0)).toBe("questoes");
    expect(parseRoundTab("outra", 3)).toBe("resumo");
    expect(parseRoundTab(["questoes", "resumo"], 3)).toBe("resumo");
  });

  it("os filtros acompanham a troca de aba", () => {
    expect(roundTabHref("r1", "questoes", { area: "MATHEMATICS", stage: null })).toBe(
      "/rodadas/r1?area=MATHEMATICS&aba=questoes",
    );
    expect(questionHref("r1", "q1")).toBe("/rodadas/r1?aba=questoes&questao=q1#questao-q1");
  });
});
