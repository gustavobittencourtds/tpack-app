import { describe, expect, it } from "vitest";
import { decodeCsv, MAX_CSV_ROWS, parseTeacherCsv } from "./csv";

function rowsOf(text: string) {
  const result = parseTeacherCsv(text);
  if (!result.ok) throw new Error(result.error);
  return result.rows;
}

describe("parseTeacherCsv", () => {
  it("lê um arquivo separado por vírgula", () => {
    const [row] = rowsOf("nome,email\nAna Lima,ana@example.com");
    expect(row).toMatchObject({ status: "valid" });
  });

  it.each([
    ["ponto e vírgula", "nome;email\nAna Lima;ana@example.com\n"],
    ["tabulação", "nome\temail\nAna Lima\tana@example.com"],
    ["quebra de linha do Windows", "nome;email\r\nAna Lima;ana@example.com\r\n"],
  ])("aceita duas colunas separadas por %s", (_label, text) => {
    const [row] = rowsOf(text);

    expect(row).toMatchObject({
      line: 2,
      status: "valid",
      data: { name: "Ana Lima", email: "ana@example.com", area: null, stage: null },
    });
  });

  it("lê o formato do Excel em português: ponto e vírgula e BOM", () => {
    const [row] = rowsOf(
      "﻿Nome;E-mail;Área;Etapa\r\nAna Lima;ana@example.com;Matemática;Ensino Médio\r\n",
    );

    expect(row?.data).toEqual({
      name: "Ana Lima",
      email: "ana@example.com",
      area: "MATHEMATICS",
      stage: "HIGH_SCHOOL",
    });
  });

  it("aceita colunas fora de ordem e colunas extras", () => {
    const [row] = rowsOf("Telefone,EMAIL,Matrícula,NOME\n555,ana@example.com,1,Ana Lima");

    expect(row?.data).toMatchObject({ name: "Ana Lima", email: "ana@example.com" });
  });

  it("aceita vírgula dentro de campo entre aspas", () => {
    const [row] = rowsOf('nome,email\n"Lima, Ana",ana@example.com');

    expect(row?.data?.name).toBe("Lima, Ana");
  });

  it("ignora acentos e maiúsculas em área e etapa", () => {
    const [row] = rowsOf(
      "nome;email;area;etapa\nAna Lima;ana@example.com;CIENCIAS DA NATUREZA;ensino fundamental anos iniciais",
    );

    expect(row?.data).toMatchObject({ area: "NATURAL_SCIENCES", stage: "ELEMENTARY_EARLY" });
  });

  it("normaliza o e-mail", () => {
    const [row] = rowsOf("nome,email\nAna Lima,  ANA@Example.COM  ");

    expect(row?.data?.email).toBe("ana@example.com");
  });

  it("aponta o erro de cada linha, com a numeração da planilha", () => {
    const rows = rowsOf(
      "nome,email\nAna Lima,ana@example.com\nB,invalido\n\nCarla Dias,carla@example.com",
    );

    expect(rows.map((row) => [row.line, row.status])).toEqual([
      [2, "valid"],
      [3, "invalid"],
      [5, "valid"],
    ]);
    expect(rows[1]?.issues).toEqual([
      "O nome precisa ter pelo menos 2 letras.",
      "Informe um e-mail válido.",
    ]);
  });

  it("aponta área e etapa desconhecidas", () => {
    const [row] = rowsOf("nome,email,area,etapa\nAna Lima,ana@example.com,Astrologia,Mestrado");

    expect(row?.status).toBe("invalid");
    expect(row?.issues).toEqual([
      "Área desconhecida: Astrologia.",
      "Etapa desconhecida: Mestrado.",
    ]);
  });

  it("marca e-mails repetidos no próprio arquivo, mesmo com outra caixa", () => {
    const rows = rowsOf("nome,email\nAna Lima,ana@example.com\nAna L.,ANA@example.com");

    expect(rows.map((row) => row.status)).toEqual(["valid", "duplicateInFile"]);
  });

  it("recusa arquivo sem as colunas obrigatórias", () => {
    expect(parseTeacherCsv("nome,telefone\nAna,555")).toEqual({
      ok: false,
      error: 'A primeira linha precisa ter as colunas "nome" e "email".',
    });
  });

  it("recusa arquivo vazio ou só com cabeçalho", () => {
    expect(parseTeacherCsv("").ok).toBe(false);
    expect(parseTeacherCsv("nome,email\n\n")).toEqual({
      ok: false,
      error: "O arquivo não tem professores.",
    });
  });

  it("recusa arquivo acima do limite", () => {
    const lines = Array.from(
      { length: MAX_CSV_ROWS + 1 },
      (_, index) => `Pessoa ${index},p${index}@example.com`,
    );

    const result = parseTeacherCsv(`nome,email\n${lines.join("\n")}`);

    expect(result.ok).toBe(false);
  });
});

describe("decodeCsv", () => {
  it("lê UTF-8", () => {
    expect(decodeCsv(new TextEncoder().encode("Área"))).toBe("Área");
  });

  it("lê Windows-1252, formato comum do Excel", () => {
    // "Área" em Windows-1252: o byte 0xC1 não é UTF-8 válido nessa posição.
    expect(decodeCsv(new Uint8Array([0xc1, 0x72, 0x65, 0x61]))).toBe("Área");
  });
});
