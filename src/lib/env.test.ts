import { describe, expect, it, vi } from "vitest";

const valid = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  BETTER_AUTH_SECRET: "a".repeat(32),
  APP_URL: "http://localhost:3000",
  INVITATION_LINK_SECRET: "b".repeat(32),
  EMAIL_TRANSPORT: "console",
};

for (const [name, value] of Object.entries(valid)) vi.stubEnv(name, value);

const { parseEnv } = await import("./env");

describe("parseEnv", () => {
  it("aceita um ambiente válido", () => {
    expect(parseEnv(valid)).toEqual(valid);
  });

  it("rejeita segredo curto, citando só o nome da variável", () => {
    const secret = "curto-demais";
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: secret })).toThrow(/BETTER_AUTH_SECRET/);
    expect(() => parseEnv({ ...valid, BETTER_AUTH_SECRET: secret })).not.toThrow(secret);
  });

  it("rejeita variável ausente", () => {
    expect(() => parseEnv({ ...valid, DATABASE_URL: undefined })).toThrow(/DATABASE_URL/);
  });

  it("exige as credenciais quando o transporte é smtp", () => {
    expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "smtp" })).toThrow(/EMAIL_USER.*EMAIL_PASS/);
    expect(
      parseEnv({ ...valid, EMAIL_TRANSPORT: "smtp", EMAIL_USER: "a", EMAIL_PASS: "b" }).EMAIL_USER,
    ).toBe("a");
  });

  it("exige o arquivo de saída quando o transporte é file", () => {
    expect(() => parseEnv({ ...valid, EMAIL_TRANSPORT: "file" })).toThrow(/EMAIL_OUTPUT_FILE/);
  });

  it("exige o segredo das tarefas agendadas em produção na Vercel", () => {
    const production = {
      ...valid,
      VERCEL_ENV: "production",
      EMAIL_TRANSPORT: "smtp",
      EMAIL_USER: "a",
      EMAIL_PASS: "b",
    };
    expect(() => parseEnv(production)).toThrow(/CRON_SECRET/);
    expect(parseEnv({ ...production, CRON_SECRET: "c".repeat(32) }).CRON_SECRET).toHaveLength(32);
  });

  it("não permite transporte de desenvolvimento em produção na Vercel", () => {
    expect(() => parseEnv({ ...valid, VERCEL_ENV: "production" })).toThrow(/EMAIL_TRANSPORT/);
  });
});
