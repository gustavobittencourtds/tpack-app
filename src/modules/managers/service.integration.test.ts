import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, extractLink, readEmails } from "@tests/support/emails";
import {
  addManager,
  createManager,
  createPlatformAdmin,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { auth } from "@/lib/auth/auth";
import { getHomePath, getUserAccess } from "@/modules/access/service";
import { getEmailProvider } from "@/modules/email/provider";
import { deliverEmail } from "@/modules/email/service";
import {
  acceptManagerInvite,
  cancelManagerInvite,
  inviteManager,
  listManagers,
  MAX_MANAGERS,
  removeManager,
  resendManagerInvite,
  resolveManagerInvite,
} from "./service";

const GUEST = "convidada@example.com";
const ACCOUNT = { name: "Pessoa Convidada", password: "senha-da-convidada-1" };

function tokenFor(email: string) {
  const message = readEmails()
    .filter(({ to }) => to === email)
    .at(-1);
  const link = extractLink(String(message?.text), /http\S+\/convite\?token=\S+/);
  return String(link.split("token=")[1]);
}

async function invited(email = GUEST) {
  const manager = await createManager({ schoolName: "Escola A" });
  await inviteManager(manager.school.id, manager.user.id, email);
  return { ...manager, schoolId: manager.school.id, token: tokenFor(email) };
}

async function inviteId(email = GUEST) {
  return (await testDb.managerInvite.findFirstOrThrow({ where: { email } })).id;
}

function signIn(email: string, password: string) {
  return auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password }),
    }),
  );
}

beforeEach(async () => {
  await resetDatabase();
  clearEmails();
});

describe("convidar", () => {
  it("envia o link sem guardá-lo no banco", async () => {
    const { school, user, token } = await invited();

    const [email] = readEmails();
    expect(email).toMatchObject({
      to: GUEST,
      subject: "Convite para a gestão de Escola A no TPACK",
      replyTo: user.email,
    });
    expect(email?.text).toContain("Pessoa de Teste convidou você");

    const signature = String(token.split(".")[1]);
    const stored = JSON.stringify([
      await testDb.managerInvite.findMany(),
      await testDb.emailOutbox.findMany(),
      await testDb.auditLog.findMany(),
    ]);
    expect(stored).not.toContain(signature);
    expect((await listManagers(school.id)).invites).toMatchObject([
      { email: GUEST, isExpired: false },
    ]);
  });

  it("responde igual quando o e-mail já tem conta ou outra escola", async () => {
    const { school, user } = await createManager();
    const other = await createManager({ email: "ocupada@example.com" });

    const results = await Promise.all([
      inviteManager(school.id, user.id, "nova@example.com"),
      inviteManager(school.id, user.id, other.user.email),
    ]);

    expect(results).toEqual([{ delivered: true }, { delivered: true }]);
  });

  it("recusa quem já está na gestão da própria escola", async () => {
    const { school, user } = await createManager();
    const { user: colleague } = await addManager(school.id);

    await expect(inviteManager(school.id, user.id, colleague.email)).rejects.toThrow(
      "já está na gestão",
    );
    expect(await testDb.managerInvite.count()).toBe(0);
  });

  it("limita o total de pessoas e convites, mas permite reenviar no limite", async () => {
    const { school, user } = await createManager();
    await testDb.managerInvite.createMany({
      data: Array.from({ length: MAX_MANAGERS - 1 }, (_, index) => ({
        schoolId: school.id,
        email: `convite${index}@example.com`,
        expiresAt: new Date(Date.now() + 86_400_000),
      })),
    });

    await expect(inviteManager(school.id, user.id, GUEST)).rejects.toThrow("até 10 pessoas");
    await expect(
      resendManagerInvite(school.id, user.id, await inviteId("convite0@example.com")),
    ).resolves.toEqual({ delivered: true });
  });

  it("não deixa encher a caixa de entrada de alguém", async () => {
    const { school, user } = await createManager();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await inviteManager(school.id, user.id, GUEST);
    }

    await expect(inviteManager(school.id, user.id, GUEST)).rejects.toThrow("Muitos convites");
    expect(readEmails()).toHaveLength(3);
  });

  it("avisa quando o e-mail não sai, e o reenvio funciona", async () => {
    const { school, user } = await createManager();
    const send = vi.spyOn(getEmailProvider(), "send").mockRejectedValueOnce(new Error("falhou"));

    expect(await inviteManager(school.id, user.id, GUEST)).toEqual({ delivered: false });
    send.mockRestore();
    expect(await resendManagerInvite(school.id, user.id, await inviteId())).toEqual({
      delivered: true,
    });
    // O que falhou sai da fila, para não haver um segundo envio depois.
    expect(await testDb.emailOutbox.count()).toBe(1);
  });

  it("não envia um convite cancelado enquanto o e-mail esperava", async () => {
    const { school, user } = await createManager();
    const row = await testDb.emailOutbox.create({
      data: {
        type: "MANAGER_INVITATION",
        schoolId: school.id,
        recipient: GUEST,
        payload: { inviteId: "nao-existe" },
      },
    });

    await deliverEmail(row.id);

    expect(readEmails()).toHaveLength(0);
    expect(await testDb.emailOutbox.count()).toBe(0);
    expect(user.email).not.toBe(GUEST);
  });
});

describe("aceitar", () => {
  it("cria a conta com o e-mail confirmado, e a pessoa entra na escola", async () => {
    const { schoolId, token } = await invited();

    expect(await resolveManagerInvite(token)).toMatchObject({
      state: "available",
      email: GUEST,
      schoolName: "Escola A",
      userId: null,
    });
    await acceptManagerInvite(token, ACCOUNT);

    const user = await testDb.user.findUniqueOrThrow({ where: { email: GUEST } });
    expect(user).toMatchObject({
      name: ACCOUNT.name,
      emailVerified: true,
      isPlatformAdmin: false,
    });
    expect((await signIn(GUEST, ACCOUNT.password)).status).toBe(200);
    const access = await getUserAccess(user.id);
    expect(access.school?.id).toBe(schoolId);
    expect(getHomePath(access)).toBe("/painel");
    const { managers, invites } = await listManagers(schoolId);
    expect(managers.map(({ email }) => email)).toEqual([expect.any(String), GUEST]);
    expect(invites).toEqual([]);
  });

  it("vale uma vez só, mesmo com dois pedidos ao mesmo tempo", async () => {
    const { token } = await invited();

    const results = await Promise.allSettled([
      acceptManagerInvite(token, ACCOUNT),
      acceptManagerInvite(token, ACCOUNT),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await testDb.user.count({ where: { email: GUEST } })).toBe(1);
    expect(await resolveManagerInvite(token)).toEqual({ state: "invalid" });
  });

  it("com conta sem escola, só liga à escola, sem mudar nome nem senha", async () => {
    const { user, password } = await createPlatformAdmin({ email: GUEST });
    const { schoolId, token } = await invited();

    expect(await resolveManagerInvite(token)).toMatchObject({ userId: user.id });
    await acceptManagerInvite(token, { name: "Outro Nome", password: "outra-senha-qualquer" });

    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe(user.name);
    expect((await signIn(GUEST, password)).status).toBe(200);
    expect((await signIn(GUEST, "outra-senha-qualquer")).status).toBe(401);
    expect((await getUserAccess(user.id)).school?.id).toBe(schoolId);
  });

  it("não tira ninguém de outra escola", async () => {
    const other = await createManager({ email: GUEST });
    const { token } = await invited();

    expect(await resolveManagerInvite(token)).toEqual({
      state: "has-school",
      schoolName: "Escola A",
    });
    await expect(acceptManagerInvite(token, ACCOUNT)).rejects.toThrow("não vale mais");
    expect((await getUserAccess(other.user.id)).school?.id).toBe(other.school.id);
  });

  it("sem conta, exige nome e senha", async () => {
    const { token } = await invited();

    await expect(acceptManagerInvite(token, null)).rejects.toThrow("crie uma senha");
    expect(await testDb.managerInvite.count()).toBe(1);
  });

  it("recusa link vencido, trocado, cancelado, adulterado ou de escola suspensa", async () => {
    const { schoolId, user, token } = await invited();

    await resendManagerInvite(schoolId, user.id, await inviteId());
    expect(await resolveManagerInvite(token)).toEqual({ state: "invalid" });
    const current = tokenFor(GUEST);
    expect((await resolveManagerInvite(current)).state).toBe("available");
    expect(await resolveManagerInvite(`${current.slice(0, -2)}xx`)).toEqual({ state: "invalid" });
    expect(await resolveManagerInvite("falso")).toEqual({ state: "invalid" });

    await testDb.school.update({ where: { id: schoolId }, data: { status: "SUSPENDED" } });
    expect((await resolveManagerInvite(current)).state).toBe("unavailable");
    await expect(acceptManagerInvite(current, ACCOUNT)).rejects.toThrow("não vale mais");
    await testDb.school.update({ where: { id: schoolId }, data: { status: "APPROVED" } });

    vi.useFakeTimers({ now: Date.now() + 8 * 86_400_000, toFake: ["Date"] });
    try {
      expect((await resolveManagerInvite(current)).state).toBe("expired");
      await expect(acceptManagerInvite(current, ACCOUNT)).rejects.toThrow("não vale mais");
      expect((await listManagers(schoolId)).invites[0]?.isExpired).toBe(true);
    } finally {
      vi.useRealTimers();
    }

    await cancelManagerInvite(schoolId, user.id, await inviteId());
    expect(await resolveManagerInvite(current)).toEqual({ state: "invalid" });
    expect(await testDb.user.count({ where: { email: GUEST } })).toBe(0);
  });
});

describe("remover", () => {
  it("tira o acesso na hora, sem apagar a conta nem o que é da escola", async () => {
    const { school, user } = await createManager();
    const { user: colleague } = await addManager(school.id);
    const round = await testDb.round.create({
      data: {
        schoolId: school.id,
        instrumentId: (await testDb.instrument.findFirstOrThrow()).id,
        createdById: colleague.id,
        closesAt: new Date(),
      },
    });

    await removeManager(school.id, user.id, colleague.id);

    const access = await getUserAccess(colleague.id);
    expect(access.school).toBeNull();
    expect(getHomePath(access)).toBe("/aguardando-aprovacao");
    expect(await testDb.user.count({ where: { id: colleague.id } })).toBe(1);
    expect(await testDb.round.count({ where: { id: round.id } })).toBe(1);
  });

  it("não deixa a pessoa remover a si, nem alguém de outra escola", async () => {
    const { school, user } = await createManager();
    const other = await createManager();

    await expect(removeManager(school.id, user.id, user.id)).rejects.toThrow("remover a si");
    await expect(removeManager(school.id, user.id, other.user.id)).rejects.toThrow(
      "não está mais na gestão",
    );
    expect(await testDb.schoolMember.count()).toBe(2);
  });

  it("nunca deixa a escola sem ninguém, mesmo com duas remoções cruzadas", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const { school, user } = await createManager();
      const { user: colleague } = await addManager(school.id);

      await Promise.allSettled([
        removeManager(school.id, user.id, colleague.id),
        removeManager(school.id, colleague.id, user.id),
      ]);

      expect(await testDb.schoolMember.count({ where: { schoolId: school.id } })).toBe(1);
    }
  });
});

describe("isolamento entre escolas", () => {
  it("não reenvia nem cancela convite de outra escola", async () => {
    await invited();
    const other = await createManager();
    const id = await inviteId();
    clearEmails();

    await expect(resendManagerInvite(other.school.id, other.user.id, id)).rejects.toThrow(
      "não existe mais",
    );
    await expect(cancelManagerInvite(other.school.id, other.user.id, id)).rejects.toThrow(
      "não existe mais",
    );

    expect(await testDb.managerInvite.count()).toBe(1);
    expect(readEmails()).toHaveLength(0);
    expect((await listManagers(other.school.id)).invites).toEqual([]);
  });
});
