import { describe, expect, it } from "vitest";
import { csvCell, toCsv } from "./csv";

describe("CSV", () => {
  it("neutraliza células que virariam fórmula na planilha", () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe('"\'=HYPERLINK(""http://x"")"');
    expect(csvCell("+5")).toBe("'+5");
    expect(csvCell("-2")).toBe("'-2");
    expect(csvCell("@SOMA(A1)")).toBe("'@SOMA(A1)");
  });

  it("protege separador, aspas e quebras de linha", () => {
    expect(csvCell("a;b")).toBe('"a;b"');
    expect(csvCell('diz "oi"')).toBe('"diz ""oi"""');
    expect(csvCell("linha 1\nlinha 2")).toBe('"linha 1\nlinha 2"');
  });

  it("mantém textos e números comuns", () => {
    expect(csvCell("Ana Lima")).toBe("Ana Lima");
    expect(csvCell("3,70")).toBe("3,70");
    expect(csvCell(12)).toBe("12");
    expect(csvCell(null)).toBe("");
  });

  it("usa BOM, ponto e vírgula e quebra de linha do Windows, para o Excel em português", () => {
    expect(
      toCsv([
        ["Nome", "Média"],
        ["Ana", "3,70"],
      ]),
    ).toBe("﻿Nome;Média\r\nAna;3,70\r\n");
  });
});
