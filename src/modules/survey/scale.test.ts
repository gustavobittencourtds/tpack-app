import { describe, expect, it } from "vitest";
import { scaleValueSchema } from "./schemas";
import { formatScale, ratioFromValue, stepValue, valueFromRatio } from "./scale";

describe("escala de 1 a 5, com intervalo de 0,1", () => {
  it.each([
    [0, "1.0"],
    [1, "5.0"],
    [0.5, "3.0"],
    [0.675, "3.7"],
  ])("a posição %d vale %s", (ratio, value) => {
    expect(valueFromRatio(ratio)).toBe(value);
  });

  it("fica dentro da escala mesmo fora da barra", () => {
    expect(valueFromRatio(-0.5)).toBe("1.0");
    expect(valueFromRatio(1.5)).toBe("5.0");
  });

  it("toda posição gera um valor aceito pelo servidor", () => {
    for (let index = 0; index <= 1000; index += 1) {
      expect(scaleValueSchema.safeParse(valueFromRatio(index / 1000)).success).toBe(true);
    }
  });

  it("alcança os 41 valores da escala", () => {
    const values = new Set<string>();
    for (let index = 0; index <= 1000; index += 1) values.add(valueFromRatio(index / 1000));

    expect(values.size).toBe(41);
  });

  it("ajusta de 0,1 em 0,1, sem erro de ponto flutuante", () => {
    expect(stepValue("3.2", 1)).toBe("3.3");
    expect(stepValue("3.3", -1)).toBe("3.2");
    expect(stepValue("1.1", -1)).toBe("1.0");
  });

  it("não ultrapassa os limites", () => {
    expect(stepValue("5.0", 1)).toBe("5.0");
    expect(stepValue("1.0", -1)).toBe("1.0");
  });

  it("volta para a mesma posição", () => {
    expect(ratioFromValue("3.0")).toBe(0.5);
  });

  it("mostra com vírgula e uma casa decimal", () => {
    expect(formatScale("3.7")).toBe("3,7");
    expect(formatScale("5")).toBe("5,0");
  });
});
