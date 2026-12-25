import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, extractLink, readEmails } from "@tests/support/emails";
import {
  createManager,
  DEFAULT_TEST_PASSWORD,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { promotePlatformAdmin } from "@/modules/access/service";
import { auth, SESSION_DURATION_SECONDS } from "./auth";

const NEW_PASSWORD = "uma-nova-senha-segura-456";

function request(path: string, body: unknown, cookie?: string) {
  return auth.handler(
    new Request(`http://localhost:3000/api/auth${path}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        origin: "http://localhost:3000",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

async function signIn(email: string, password: string) {
  return request("/sign-in/email", { email, password });
}

async function requestResetToken(email: string) {
  const response = await request("/request-password-reset", {
    email,
    redirectTo: "/redefinir-senha",
  });
  expect(response.status).toBe(200);
  await vi.waitFor(() => expect(readEmails()).toHaveLength(1));
  const link = extractLink(String(readEmails()[0]?.text), /http\S+reset-password\/\S+/);
  return String(new URL(link).pathname.split("/").at(-1));
}

describe("autenticação", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("entra com a senha correta e cria sessão de 7 dias, sem renovação", async () => {
    const { user, password } = await createManager();

    const response = await signIn(user.email, password);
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

    const wrongPassword = await signIn(user.email, "senha-errada-123");
    const unknownEmail = await signIn("ninguem@example.com", "senha-errada-123");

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

  it("mantém fechada a rota pública de cadastro do Better Auth", async () => {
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

describe("limite de tentativas por conta", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  /** Cada tentativa zera o limite por IP, como se viesse de outro endereço. */
  async function failFromManyAddresses(email: string, times: number) {
    const statuses: number[] = [];
    for (let attempt = 0; attempt < times; attempt += 1) {
      await testDb.rateLimit.deleteMany({ where: { key: { not: { startsWith: "sign-in:" } } } });
      statuses.push((await signIn(email, "senha-errada-123")).status);
    }
    await testDb.rateLimit.deleteMany({ where: { key: { not: { startsWith: "sign-in:" } } } });
    return statuses;
  }

  it("bloqueia depois de 10 erros, mesmo com a senha certa", async () => {
    const { user, password } = await createManager();

    const statuses = await failFromManyAddresses(user.email, 11);

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses[10]).toBe(429);
    expect((await signIn(user.email.toUpperCase(), password)).status).toBe(429);
    expect(await testDb.session.count()).toBe(0);
  });

  it("bloqueia também um e-mail sem conta, para não revelar quem tem", async () => {
    const statuses = await failFromManyAddresses("ninguem@example.com", 11);

    expect(statuses[10]).toBe(429);
  });

  it("não afeta outras contas", async () => {
    const { user } = await createManager();
    const other = await createManager();
    await failFromManyAddresses(user.email, 11);

    expect((await signIn(other.user.email, other.password)).status).toBe(200);
  });

  it("recomeça a contagem depois de uma entrada certa", async () => {
    const { user, password } = await createManager();
    await failFromManyAddresses(user.email, 9);
    expect((await signIn(user.email, password)).status).toBe(200);

    expect(await failFromManyAddresses(user.email, 9)).toEqual(Array(9).fill(401));
  });

  it("libera o dono da conta quando ele redefine a senha", async () => {
    const { user } = await createManager();
    await failFromManyAddresses(user.email, 11);

    const token = await requestResetToken(user.email);
    await request("/reset-password", { newPassword: NEW_PASSWORD, token });

    expect((await signIn(user.email, NEW_PASSWORD)).status).toBe(200);
  });
});

describe("e-mail não confirmado", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("não entra, e recebe outro link só com a senha certa", async () => {
    const { user, password } = await createManager({ emailVerified: false });

    const wrong = await signIn(user.email, "senha-errada-123");
    expect(wrong.status).toBe(401);
    expect(readEmails()).toHaveLength(0);

    const right = await signIn(user.email, password);
    expect(right.status).toBe(403);
    expect(await right.json()).toMatchObject({ code: "EMAIL_NOT_VERIFIED" });
    expect(await testDb.session.count()).toBe(0);
    await vi.waitFor(() => expect(readEmails()).toHaveLength(1));
    expect(readEmails()[0]?.text).toContain("http://localhost:3000/confirmar-email?token=");
  });

  it("limita os links enviados ao mesmo endereço", async () => {
    const { user, password } = await createManager({ emailVerified: false });

    for (let attempt = 0; attempt < 5; attempt += 1) await signIn(user.email, password);

    await vi.waitFor(() => expect(readEmails()).toHaveLength(3));
    const { count } = await testDb.rateLimit.findUniqueOrThrow({
      where: { key: `email-confirmation:${user.email}` },
    });
    expect(count).toBe(5);
    expect(readEmails()).toHaveLength(3);
  });

  it("fica confirmado ao redefinir a senha, e o pedido segue para análise", async () => {
    const { user } = await createManager({ emailVerified: false, schoolStatus: "PENDING" });
    const token = await requestResetToken(user.email);
    await testDb.user.create({
      data: { id: "admin", name: "Admin", email: "admin@example.com", isPlatformAdmin: true },
    });

    await request("/reset-password", { newPassword: NEW_PASSWORD, token });

    expect((await signIn(user.email, NEW_PASSWORD)).status).toBe(200);
    await vi.waitFor(() =>
      expect(readEmails().map((email) => email.to)).toEqual([user.email, "admin@example.com"]),
    );
  });
});

describe("recuperação de senha", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("troca a senha, invalida a antiga e encerra as sessões abertas", async () => {
    const { user, password } = await createManager();
    await signIn(user.email, password);
    expect(await testDb.session.count({ where: { userId: user.id } })).toBe(1);

    const token = await requestResetToken(user.email);
    const response = await request("/reset-password", { newPassword: NEW_PASSWORD, token });

    expect(response.status).toBe(200);
    expect(await testDb.session.count({ where: { userId: user.id } })).toBe(0);
    expect((await signIn(user.email, password)).status).toBe(401);
    expect((await signIn(user.email, NEW_PASSWORD)).status).toBe(200);
  });

  it("não aceita o mesmo link duas vezes", async () => {
    const { user } = await createManager();
    const token = await requestResetToken(user.email);

    await request("/reset-password", { newPassword: NEW_PASSWORD, token });
    const second = await request("/reset-password", {
      newPassword: "outra-senha-segura-789",
      token,
    });

    expect(second.status).toBe(400);
    expect((await signIn(user.email, NEW_PASSWORD)).status).toBe(200);
  });

  it("não aceita link expirado", async () => {
    const { user } = await createManager();
    const token = await requestResetToken(user.email);
    await testDb.verification.updateMany({ data: { expiresAt: new Date(Date.now() - 1000) } });

    const response = await request("/reset-password", { newPassword: NEW_PASSWORD, token });

    expect(response.status).toBe(400);
    expect((await signIn(user.email, DEFAULT_TEST_PASSWORD)).status).toBe(200);
  });

  it("responde igual para e-mail inexistente, sem enviar nada", async () => {
    const { user } = await createManager();

    const known = await request("/request-password-reset", { email: user.email });
    const unknown = await request("/request-password-reset", { email: "ninguem@example.com" });

    expect(unknown.status).toBe(known.status);
    expect(await unknown.json()).toEqual(await known.json());
    await vi.waitFor(() => expect(readEmails()).toHaveLength(1));
    expect(readEmails()[0]?.to).toBe(user.email);
  });

  it("não grava o link de redefinição na fila de e-mails", async () => {
    const { user } = await createManager();

    await requestResetToken(user.email);

    expect(await testDb.emailOutbox.count()).toBe(0);
  });

  it("recusa senha curta", async () => {
    const { user } = await createManager();
    const token = await requestResetToken(user.email);

    const response = await request("/reset-password", { newPassword: "curta", token });

    expect(response.status).toBe(400);
  });

  it("permite a um administrador novo definir a primeira senha", async () => {
    const admin = await promotePlatformAdmin("admin-novo@example.com", "Administração");

    const token = await requestResetToken(admin.email);
    const response = await request("/reset-password", { newPassword: NEW_PASSWORD, token });

    expect(response.status).toBe(200);
    expect((await signIn(admin.email, NEW_PASSWORD)).status).toBe(200);
  });
});

describe("alteração de senha", () => {
  beforeEach(resetDatabase);

  async function signedInCookie() {
    const { user, password } = await createManager();
    const response = await signIn(user.email, password);
    return { user, password, cookie: String(response.headers.get("set-cookie")) };
  }

  it("exige a senha atual", async () => {
    const { user, password, cookie } = await signedInCookie();

    const response = await request(
      "/change-password",
      { currentPassword: "senha-errada-123", newPassword: NEW_PASSWORD },
      cookie,
    );

    expect(response.status).toBe(400);
    expect((await signIn(user.email, password)).status).toBe(200);
  });

  it("troca a senha e encerra as outras sessões", async () => {
    const { user, password, cookie } = await signedInCookie();
    await signIn(user.email, password);
    expect(await testDb.session.count({ where: { userId: user.id } })).toBe(2);

    const response = await request(
      "/change-password",
      { currentPassword: password, newPassword: NEW_PASSWORD, revokeOtherSessions: true },
      cookie,
    );

    expect(response.status).toBe(200);
    expect(await testDb.session.count({ where: { userId: user.id } })).toBe(1);
    expect((await signIn(user.email, NEW_PASSWORD)).status).toBe(200);
  });

  it("não funciona sem sessão", async () => {
    const response = await request("/change-password", {
      currentPassword: DEFAULT_TEST_PASSWORD,
      newPassword: NEW_PASSWORD,
    });

    expect(response.status).toBe(401);
  });
});
