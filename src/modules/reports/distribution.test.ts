import { describe, expect, it } from "vitest";
import { countByRange, describeDistribution, RANGE_EDGES, scalePercent } from "./distribution";

const counts = (values: number[]) => countByRange(values).map(({ count }) => count);

describe("distribuição das respostas", () => {
  it("posiciona a escala de 1 a 5 na largura toda", () => {
    expect([1, 3, 5].map(scalePercent)).toEqual([0, 50, 100]);
    expect(scalePercent(3.1)).toBeCloseTo(52.5, 10);
  });

  it("divide a escala em oito faixas de meio ponto", () => {
    expect(RANGE_EDGES).toEqual([1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5]);
    expect(counts([])).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
  });

  it("conta cada professor uma vez, em toda a escala de 0,1 em 0,1", () => {
    const scale = Array.from({ length: 41 }, (_, index) => (10 + index) / 10);

    // Cinco décimos por faixa. A última tem seis, porque inclui o 5.
    expect(counts(scale)).toEqual([5, 5, 5, 5, 5, 5, 5, 6]);
  });

  it("quem está no limite entra na faixa de cima, e só abaixo de 3,5 é laranja", () => {
    expect(counts([3.4, 3.475, 3.5])).toEqual([0, 0, 0, 0, 2, 1, 0, 0]);
    expect(
      countByRange([])
        .filter(({ isLow }) => isLow)
        .map(({ to }) => to),
    ).toEqual([1.5, 2, 2.5, 3, 3.5]);
  });

  it("não erra a faixa por causa da conta com decimais", () => {
    expect(counts([3.4999999999999996, 3.9999999999999996])).toEqual([0, 0, 0, 0, 0, 1, 1, 0]);
  });

  it("descreve o gráfico em palavras, na ordem da escala e sem as faixas vazias", () => {
    expect(describeDistribution([4.6, 3, 3.2])).toBe(
      "de 3 a menos de 3,5: 2 professores; de 4,5 a 5: 1 professor",
    );
  });
});
