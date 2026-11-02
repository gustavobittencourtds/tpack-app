import { beforeEach, describe, expect, it } from "vitest";
import { resetDatabase, testDb } from "@tests/support/factories";
import { consumeRateLimit, getClientIp } from "./rate-limit";

const rule = { max: 2, windowSeconds: 60 };

describe("consumeRateLimit", () => {
  beforeEach(resetDatabase);

  it("bloqueia depois do limite, por chave", async () => {
    expect(await consumeRateLimit("a", rule)).toBe(true);
    expect(await consumeRateLimit("a", rule)).toBe(true);
    expect(await consumeRateLimit("a", rule)).toBe(false);
    expect(await consumeRateLimit("b", rule)).toBe(true);
  });

  it("não conta a mais em tentativas simultâneas", async () => {
    const results = await Promise.all(Array.from({ length: 6 }, () => consumeRateLimit("c", rule)));

    expect(results.filter(Boolean)).toHaveLength(2);
  });

  it("libera quando a janela termina", async () => {
    await consumeRateLimit("d", rule);
    await consumeRateLimit("d", rule);
    await testDb.rateLimit.update({
      where: { key: "d" },
      data: { lastRequest: BigInt(Date.now() - 61_000) },
    });

    expect(await consumeRateLimit("d", rule)).toBe(true);
  });
});

describe("getClientIp", () => {
  it("usa o primeiro endereço", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.9, 10.0.0.1" });

    expect(getClientIp(headers)).toBe("203.0.113.9");
  });
});
