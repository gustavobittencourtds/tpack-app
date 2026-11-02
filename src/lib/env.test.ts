import { describe, expect, it, vi } from "vitest";

vi.stubEnv("DATABASE_URL", "postgresql://user:pass@localhost:5432/db");
vi.stubEnv("BETTER_AUTH_SECRET", "a".repeat(32));
vi.stubEnv("APP_URL", "http://localhost:3000");

const { parseEnv } = await import("./env");

const valid = {
  DATABASE_URL: "postgresql://user:pass@localhost:5432/db",
  BETTER_AUTH_SECRET: "a".repeat(32),
  APP_URL: "http://localhost:3000",
};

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
});
