import { describe, expect, it } from "vitest";
import { errorSummary } from "./errors";

describe("resumo de um erro para o log", () => {
  it("diz o tipo, o código e o lugar, sem a mensagem", () => {
    const error = Object.assign(new TypeError("falha com ana@example.com\nsenha=segredo"), {
      code: "P2002",
    });

    const summary = errorSummary(error);

    expect(summary).toMatchObject({ name: "TypeError", code: "P2002" });
    expect(JSON.stringify(summary)).toContain("errors.test.ts");
    expect(JSON.stringify(summary)).not.toMatch(/ana@example\.com|segredo/);
  });

  it("não repete um valor lançado que não é um erro", () => {
    expect(errorSummary("ana@example.com")).toEqual({ name: "Desconhecido" });
  });
});
