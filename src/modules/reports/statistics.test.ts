import { describe, expect, it } from "vitest";
import { interpret } from "./interpretation";
import { average, formatModes, formatNumber, summarize } from "./statistics";

function formatted(values: number[]) {
  const statistics = summarize(values);
  if (!statistics) throw new Error("Sem respostas");
  return {
    mean: formatNumber(statistics.mean),
    standardDeviation: formatNumber(statistics.standardDeviation),
    median: formatNumber(statistics.median),
    modes: formatModes(statistics.modes),
    range: formatNumber(statistics.range),
    coefficientOfVariation: `${formatNumber(statistics.coefficientOfVariation)}%`,
  };
}

describe("estatísticas, conferidas com o PDF da Figura A.13 do artigo", () => {
  // Rodada 6 do artigo, com 2 professores. Cada linha reproduz uma questão da figura.
  it.each([
    [
      [3.0, 3.2],
      ["3,10", "0,10", "3,10", "3,00 e 3,20", "0,20", "3,23%"],
    ],
    [
      [3.0, 3.9],
      ["3,45", "0,45", "3,45", "3,00 e 3,90", "0,90", "13,04%"],
    ],
    [
      [3.0, 4.4],
      ["3,70", "0,70", "3,70", "3,00 e 4,40", "1,40", "18,92%"],
    ],
    [
      [3.0, 4.5],
      ["3,75", "0,75", "3,75", "3,00 e 4,50", "1,50", "20,00%"],
    ],
    [
      [3.0, 4.6],
      ["3,80", "0,80", "3,80", "3,00 e 4,60", "1,60", "21,05%"],
    ],
    [
      [3.0, 4.8],
      ["3,90", "0,90", "3,90", "3,00 e 4,80", "1,80", "23,08%"],
    ],
  ])("%j", (values, expected) => {
    const [mean, standardDeviation, median, modes, range, coefficientOfVariation] = expected;

    expect(formatted(values)).toEqual({
      mean,
      standardDeviation,
      median,
      modes,
      range,
      coefficientOfVariation,
    });
  });
});

describe("estatísticas, casos gerais", () => {
  it("usa o desvio padrão populacional, dividido por n", () => {
    // Amostral (n-1) daria 1,00. O sistema aprovado usa o populacional.
    expect(summarize([2, 3, 4])?.standardDeviation).toBeCloseTo(0.8165, 4);
  });

  it("calcula a mediana com número ímpar e par de respostas", () => {
    expect(summarize([5, 1, 3])?.median).toBe(3);
    expect(summarize([4, 1, 3, 2])?.median).toBe(2.5);
  });

  it("devolve uma só moda quando não há empate", () => {
    expect(summarize([3.7, 3.7, 4.1])?.modes).toEqual([3.7]);
  });

  it("devolve todos os valores quando nenhum se repete, como a v1", () => {
    expect(summarize([1.2, 4.8, 3.3])?.modes).toEqual([1.2, 3.3, 4.8]);
  });

  it("não sofre com erro de ponto flutuante nos empates", () => {
    // 0.1 + 0.2 em ponto flutuante não é 0.3.
    expect(summarize([0.1 + 0.2 + 3, 3.3, 4])?.modes).toEqual([3.3]);
  });

  it("com uma resposta, desvio, amplitude e CV são zero", () => {
    expect(summarize([3.7])).toMatchObject({
      n: 1,
      mean: 3.7,
      standardDeviation: 0,
      range: 0,
      coefficientOfVariation: 0,
      modes: [3.7],
    });
  });

  it("sem respostas, não há estatística", () => {
    expect(summarize([])).toBeNull();
  });

  it("a nota do construto é a média das questões", () => {
    expect(average([3.0, 3.5, 4.0, 4.5])).toBe(3.75);
    expect(average([])).toBeNull();
  });
});

describe("interpretações e sugestões, com os textos e limites da v1", () => {
  function readings(values: number[]) {
    const statistics = summarize(values);
    if (!statistics) throw new Error("Sem respostas");
    return Object.fromEntries(interpret(statistics).map((item) => [item.key, item]));
  }

  it("média abaixo de 3,5 é baixa; 3,5 em diante é alta", () => {
    expect(readings([3.4]).mean?.interpretation).toBe(
      "Uma média baixa indica que o grupo não se sente confiante.",
    );
    expect(readings([3.5]).mean?.interpretation).toBe(
      "Uma média alta mostra segurança na prática.",
    );
  });

  it("desvio padrão acima de 1 é alto; 1 exato ainda é baixo", () => {
    expect(readings([1, 3.2]).standardDeviation?.suggestion).toBe(
      "Promova discussões para alinhar as percepções.",
    );
    expect(readings([2, 4]).standardDeviation?.interpretation).toBe(
      "Se for baixo, todos responderam de forma parecida.",
    );
  });

  it("mediana a mais de 0,5 da média indica extremos", () => {
    // Média 3,0 e mediana 4,0.
    expect(readings([1, 4, 4]).median?.interpretation).toContain("muito diferente da média");
    expect(readings([3, 3, 3]).median?.interpretation).toContain("próxima da média");
  });

  it("com empate, usa a moda mais distante da média, em vez de cair sempre em 'reflete bem'", () => {
    // Média 3,0. Modas 1,0 e 5,0, ambas a 2 pontos da média.
    expect(readings([1, 1, 3, 5, 5]).mode?.interpretation).toBe(
      "Quando está longe da média, indica que a resposta mais escolhida não representa o grupo todo.",
    );
    // Modas 2,9 e 3,1, perto da média.
    expect(readings([2.9, 3.1]).mode?.interpretation).toBe(
      "A resposta mais comum reflete bem a opinião do grupo.",
    );
  });

  it("amplitude acima de 2 é grande", () => {
    expect(readings([1, 3.1]).range?.interpretation).toContain("muito variadas");
    expect(readings([1, 3]).range?.interpretation).toContain("próximas");
  });

  it("CV acima de 20% é alto; 20% exato ainda é baixo", () => {
    expect(readings([3.0, 4.5]).coefficientOfVariation).toMatchObject({
      value: "20,00%",
      interpretation: "Um valor baixo mostra que o grupo pensa parecido.",
    });
    expect(readings([3.0, 4.6]).coefficientOfVariation?.interpretation).toBe(
      "Quanto maior o CV, mais diferentes são as respostas.",
    );
  });

  it("traz as 6 métricas, na ordem do sistema aprovado", () => {
    const statistics = summarize([3, 4]);
    expect(statistics && interpret(statistics).map((item) => item.name)).toEqual([
      "Média",
      "Desvio padrão",
      "Mediana",
      "Moda",
      "Amplitude",
      "Coeficiente de variação",
    ]);
  });
});
