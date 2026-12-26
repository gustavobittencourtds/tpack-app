import { describe, expect, it } from "vitest";
import { findPriorities } from "./priorities";
import type { SectionResult } from "./service";
import { summarize } from "./statistics";

function section(
  answers: Record<string, number[]>,
  kind: SectionResult["kind"] = "CONSTRUCT",
): SectionResult {
  return {
    id: "s1",
    key: "PK",
    title: "Conhecimento pedagógico",
    kind,
    scores: [],
    construct: null,
    questions: Object.entries(answers).map(([id, values]) => ({
      id,
      text: `Questão ${id}`,
      values,
      statistics: summarize(values),
      readings: [],
    })),
  };
}

const ids = (sections: SectionResult[], limit?: number) =>
  findPriorities(sections, limit).items.map(({ questionId }) => questionId);

describe("questões que mais pedem atenção", () => {
  it("começa pelas médias abaixo de 3,5, da menor para a maior", () => {
    expect(ids([section({ a: [3.4, 3.4], b: [2, 2], c: [3.5, 3.5], d: [3, 3] })])).toEqual([
      "b",
      "d",
      "a",
    ]);
  });

  it("depois das médias baixas, traz as que mais dividem o grupo", () => {
    // Médias a partir de 3,5: "a" tem desvio de 1,2 e "b", de 1,4.
    const sections = [section({ a: [5, 2.6], b: [5, 2.2], c: [3.4, 3.4], d: [4, 4] })];

    expect(ids(sections)).toEqual(["c", "b", "a"]);
  });

  it("usa os limites aprovados: 3,5 de média e 1 de desvio ainda não pedem atenção", () => {
    expect(findPriorities([section({ a: [3.5, 3.5], b: [5, 3] })])).toEqual({
      items: [],
      total: 0,
    });
  });

  it("explica o motivo e conta todas, mesmo mostrando só três", () => {
    const { items, total } = findPriorities([
      section({ a: [1, 4.4], b: [3, 3], c: [3.1, 3.1], d: [3.2, 3.2] }),
    ]);

    expect(total).toBe(4);
    expect(items).toHaveLength(3);
    expect(items[0]?.reasons).toEqual([
      "Média de 2,70, abaixo de 3,5.",
      "Respostas muito diferentes entre si (desvio padrão de 1,70).",
    ]);
    expect(items[1]?.reasons).toEqual(["Média de 3,00, abaixo de 3,5."]);
  });

  it("com a mesma média, vem antes a questão que mais divide o grupo", () => {
    expect(ids([section({ a: [3, 3], b: [2, 4] })])).toEqual(["b", "a"]);
  });

  it("ignora as questões complementares e as sem resposta", () => {
    expect(ids([section({ a: [1, 1] }, "COMPLEMENTARY"), section({ b: [] })])).toEqual([]);
  });
});
