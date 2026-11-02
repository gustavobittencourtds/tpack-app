import { beforeEach, describe, expect, it } from "vitest";
import { createManager, resetDatabase, testDb } from "@tests/support/factories";
import { auth, SESSION_DURATION_SECONDS } from "./auth";

function request(path: string, body: unknown) {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify(body),
    }),
  );
}

describe("autenticação", () => {
  beforeEach(resetDatabase);

  it("entra com a senha correta e cria sessão de 7 dias, sem renovação", async () => {
    const { user, password } = await createManager();

    const response = await request("/sign-in/email", { email: user.email, password });
    expect(response.status).toBe(200);

    const session = await testDb.session.findFirstOrThrow({ where: { userId: user.id } });
    const durationSeconds = (session.expiresAt.getTime() - Date.now()) / 1000;
    expect(durationSeconds).toBeGreaterThan(SESSION_DURATION_SECONDS - 60);
    expect(durationSeconds).toBeLessThanOrEqual(SESSION_DURATION_SECONDS);

    const cookie = response.headers.get("set-cookie");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(auth.options.session?.disableSessionRefresh).toBe(true);
  });

  it("responde da mesma forma para senha errada e e-mail inexistente", async () => {
    const { user } = await createManager();

    const wrongPassword = await request("/sign-in/email", {
      email: user.email,
      password: "senha-errada-123",
    });
    const unknownEmail = await request("/sign-in/email", {
      email: "ninguem@example.com",
      password: "senha-errada-123",
    });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(await wrongPassword.json()).toEqual(await unknownEmail.json());
  });

  it("rejeita operadores no lugar do e-mail", async () => {
    const { password } = await createManager();

    const response = await request("/sign-in/email", { email: { $ne: null }, password });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(500);
    expect(await testDb.session.count()).toBe(0);
  });

  it("mantém o cadastro público fechado", async () => {
    const response = await request("/sign-up/email", {
      name: "Intruso",
      email: "intruso@example.com",
      password: "uma-senha-qualquer-123",
      isPlatformAdmin: true,
    });

    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(await testDb.user.count({ where: { email: "intruso@example.com" } })).toBe(0);
  });
});
