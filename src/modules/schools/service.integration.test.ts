import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, extractLink, readEmails } from "@tests/support/emails";
import {
  createManager,
  createPlatformAdmin,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { auth } from "@/lib/auth/auth";
import { getHomePath, getUserAccess } from "@/modules/access/service";
import type { RegisterSchoolInput } from "./schemas";
import {
  approveSchool,
  createAdminSchool,
  listSchoolsForReview,
  reactivateSchool,
  registerSchool,
  rejectSchool,
  suspendSchool,
} from "./service";

const input: RegisterSchoolInput = {
  schoolName: "Escola Nova",
  name: "Gestora Nova",
  email: "nova@example.com",
  password: "uma-senha-segura-123",
  confirmPassword: "uma-senha-segura-123",
};

async function signIn(email: string, password: string) {
  return auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password }),
    }),
  );
}

/** O token do link de confirmação mais recente enviado ao endereço. */
async function confirmationToken(email: string) {
  await vi.waitFor(() => expect(readEmails().some((item) => item.to === email)).toBe(true), {
    timeout: 5_000,
  });
  const message = readEmails()
    .filter((item) => item.to === email)
    .at(-1);
  const link = extractLink(String(message?.text), /http\S+confirmar-email\S+/);
  return String(new URL(link).searchParams.get("token"));
}

function confirm(token: string) {
  return auth.api.verifyEmail({ query: { token } });
}

describe("cadastro de escola", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("cria escola pendente, gestor com senha válida e registro de auditoria", async () => {
    await registerSchool(input);

    const user = await testDb.user.findUniqueOrThrow({ where: { email: input.email } });
    const access = await getUserAccess(user.id);
    expect(access.school).toMatchObject({ name: "Escola Nova", status: "PENDING" });
    expect(access.isPlatformAdmin).toBe(false);
    expect(user.emailVerified).toBe(false);
    expect(await testDb.auditLog.count({ where: { action: "SCHOOL_REQUESTED" } })).toBe(1);

    await confirm(await confirmationToken(input.email));
    expect((await signIn(input.email, input.password)).status).toBe(200);
  });

  it("nunca guarda a senha em texto puro", async () => {
    await registerSchool(input);

    const account = await testDb.account.findFirstOrThrow();
    expect(account.password).not.toContain(input.password);
  });

  it("avisa os administradores só depois da confirmação, uma vez", async () => {
    const { user: admin } = await createPlatformAdmin();
    const toAdmin = () => readEmails().filter((email) => email.to === admin.email);

    await registerSchool(input);
    const token = await confirmationToken(input.email);
    expect(await testDb.emailOutbox.count()).toBe(0);

    await Promise.all([confirm(token), confirm(token)]);
    await confirm(token);

    await vi.waitFor(() => expect(toAdmin()).toHaveLength(1));
    expect(toAdmin()[0]?.text).toContain("Escola Nova");
    expect(toAdmin()[0]?.text).toContain("http://localhost:3000/admin");
    expect(await testDb.emailOutbox.count()).toBe(1);
  });

  it("não grava o link de confirmação no banco", async () => {
    await registerSchool(input);
    const token = await confirmationToken(input.email);

    expect(await testDb.emailOutbox.count()).toBe(0);
    expect(await testDb.verification.count()).toBe(0);
    expect(JSON.stringify(await testDb.auditLog.findMany())).not.toContain(token);
  });

  it("recusa um link adulterado", async () => {
    await registerSchool(input);
    const token = await confirmationToken(input.email);

    await expect(confirm(`${token.slice(0, -4)}AAAA`)).rejects.toThrow();

    const user = await testDb.user.findUniqueOrThrow({ where: { email: input.email } });
    expect(user.emailVerified).toBe(false);
  });

  it("não altera a conta existente e avisa o dono do e-mail", async () => {
    const { user, school, password } = await createManager({ email: input.email });

    await registerSchool({ ...input, schoolName: "Escola Intrusa" });

    expect(await testDb.school.count()).toBe(1);
    expect((await getUserAccess(user.id)).school?.id).toBe(school.id);
    expect((await signIn(input.email, password)).status).toBe(200);
    expect((await signIn(input.email, input.password)).status).toBe(401);
    await vi.waitFor(() => {
      expect(readEmails().map((email) => email.to)).toEqual([input.email]);
    });
  });

  it("limita os avisos enviados ao mesmo e-mail", async () => {
    await createManager({ email: input.email });

    await registerSchool(input);
    await registerSchool(input);
    await registerSchool(input);

    expect(await testDb.emailOutbox.count()).toBe(2);
  });

  it("cria uma só conta em cadastros simultâneos", async () => {
    await Promise.all([registerSchool(input), registerSchool(input), registerSchool(input)]);

    expect(await testDb.user.count({ where: { email: input.email } })).toBe(1);
    expect(await testDb.school.count()).toBe(1);
  });
});

describe("análise de solicitações", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("aprova, registra quem aprovou e avisa o gestor", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { user: manager, school } = await createManager({ schoolStatus: "PENDING" });

    await approveSchool(school.id, admin.id);

    const updated = await testDb.school.findUniqueOrThrow({ where: { id: school.id } });
    expect(updated.status).toBe("APPROVED");
    expect(updated.reviewedById).toBe(admin.id);
    expect(updated.reviewedAt).not.toBeNull();
    expect(
      await testDb.auditLog.count({
        where: { action: "SCHOOL_APPROVED", actorUserId: admin.id, schoolId: school.id },
      }),
    ).toBe(1);
    await vi.waitFor(() => {
      expect(readEmails().map((email) => email.to)).toEqual([manager.email]);
    });
    expect(readEmails()[0]?.subject).toContain("aprovado");
  });

  it("recusa e avisa o gestor", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { user: manager, school } = await createManager({ schoolStatus: "PENDING" });

    await rejectSchool(school.id, admin.id);

    expect((await getUserAccess(manager.id)).school?.status).toBe("REJECTED");
    await vi.waitFor(() => expect(readEmails()).toHaveLength(1));
  });

  it("não recusa uma escola já aprovada", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { school } = await createManager({ schoolStatus: "APPROVED" });

    await expect(rejectSchool(school.id, admin.id)).rejects.toThrow("já mudou");
    expect((await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).status).toBe(
      "APPROVED",
    );
  });

  it("permite corrigir uma recusa, aprovando depois", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { school } = await createManager({ schoolStatus: "REJECTED" });

    await approveSchool(school.id, admin.id);

    expect((await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).status).toBe(
      "APPROVED",
    );
  });

  it("aplica uma só decisão em aprovações simultâneas", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { school } = await createManager({ schoolStatus: "PENDING" });

    const results = await Promise.allSettled([
      approveSchool(school.id, admin.id),
      approveSchool(school.id, admin.id),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await testDb.auditLog.count({ where: { action: "SCHOOL_APPROVED" } })).toBe(1);
  });

  it("mostra primeiro as decisões mais recentes, mesmo com escolas sem data de análise", async () => {
    const { user: admin } = await createPlatformAdmin();
    await createManager({ schoolStatus: "APPROVED" });
    const { school } = await createManager({ schoolStatus: "PENDING" });

    await approveSchool(school.id, admin.id);

    const { reviewed } = await listSchoolsForReview();
    expect(reviewed[0]?.id).toBe(school.id);
  });

  it("separa pendentes, da mais antiga para a mais nova, do histórico", async () => {
    const { school: older } = await createManager({ schoolStatus: "PENDING" });
    const { school: newer } = await createManager({ schoolStatus: "PENDING" });
    await createManager({ schoolStatus: "APPROVED" });

    const { pending, reviewed } = await listSchoolsForReview();

    expect(pending.map((item) => item.id)).toEqual([older.id, newer.id]);
    expect(reviewed).toHaveLength(1);
    expect(pending[0]?.managers.map(({ email }) => email)).toEqual([
      expect.stringContaining("@example.com"),
    ]);
  });
});

describe("e-mail ainda não confirmado", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("não deixa aprovar a escola", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { school } = await createManager({ schoolStatus: "PENDING", emailVerified: false });

    await expect(approveSchool(school.id, admin.id)).rejects.toThrow("não confirmou o e-mail");

    const unchanged = await testDb.school.findUniqueOrThrow({ where: { id: school.id } });
    expect(unchanged).toMatchObject({ status: "PENDING", reviewedAt: null });
    expect(await testDb.auditLog.count()).toBe(0);
    expect((await listSchoolsForReview()).pending[0]?.isEmailConfirmed).toBe(false);
  });

  it("deixa recusar, sem escrever para um endereço que pode ser de outra pessoa", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { school } = await createManager({ schoolStatus: "PENDING", emailVerified: false });

    await rejectSchool(school.id, admin.id);

    expect((await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).status).toBe(
      "REJECTED",
    );
    expect(await testDb.emailOutbox.count()).toBe(0);
  });
});

describe("suspensão", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  const statusOf = async (id: string) =>
    (await testDb.school.findUniqueOrThrow({ where: { id } })).status;

  it("suspende e reativa, com registro e aviso ao gestor", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { user: manager, school } = await createManager();

    await suspendSchool(school.id, admin.id);
    expect(await statusOf(school.id)).toBe("SUSPENDED");
    await vi.waitFor(() => expect(readEmails()).toHaveLength(1));

    await reactivateSchool(school.id, admin.id);
    expect(await statusOf(school.id)).toBe("APPROVED");
    await vi.waitFor(() => expect(readEmails()).toHaveLength(2));

    expect(readEmails().map((email) => [email.to, email.subject])).toEqual([
      [manager.email, "Seu acesso ao TPACK foi suspenso"],
      [manager.email, "Seu acesso ao TPACK foi reativado"],
    ]);
    const log = await testDb.auditLog.findMany({ orderBy: { createdAt: "asc" } });
    expect(log.map(({ action, actorUserId }) => [action, actorUserId])).toEqual([
      ["SCHOOL_SUSPENDED", admin.id],
      ["SCHOOL_REACTIVATED", admin.id],
    ]);
  });

  it("só vale para escolas aprovadas, e uma suspensa não volta pela aprovação", async () => {
    const { user: admin } = await createPlatformAdmin();
    const { school: pending } = await createManager({ schoolStatus: "PENDING" });
    const { school: suspended } = await createManager({ schoolStatus: "SUSPENDED" });

    await expect(suspendSchool(pending.id, admin.id)).rejects.toThrow("já mudou");
    await expect(reactivateSchool(pending.id, admin.id)).rejects.toThrow("já mudou");
    await expect(approveSchool(suspended.id, admin.id)).rejects.toThrow("já mudou");

    expect(await statusOf(pending.id)).toBe("PENDING");
    expect(await statusOf(suspended.id)).toBe("SUSPENDED");
  });

  it("não suspende a escola de um administrador", async () => {
    const { user: admin } = await createPlatformAdmin();
    const schoolId = await createAdminSchool(admin.id, "Escola do Admin");

    await expect(suspendSchool(schoolId, admin.id)).rejects.toThrow("não pode ser suspensa");

    expect(await statusOf(schoolId)).toBe("APPROVED");
  });

  it("acha pela busca uma escola fora das decisões recentes", async () => {
    const { user, school } = await createManager({ schoolName: "Colégio Antigo" });
    for (let index = 0; index < 20; index += 1) {
      const { school: recent } = await createManager();
      await testDb.school.update({ where: { id: recent.id }, data: { reviewedAt: new Date() } });
    }

    const ids = async (search?: string) =>
      (await listSchoolsForReview(search)).reviewed.map((item) => item.id);

    expect(await ids()).not.toContain(school.id);
    expect(await ids("colégio ant")).toEqual([school.id]);
    expect(await ids(user.email.toUpperCase())).toEqual([school.id]);
    expect(await ids("não existe")).toEqual([]);
  });
});

describe("escola do administrador", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("nasce aprovada, sem e-mails, e libera a área da escola", async () => {
    const { user: admin } = await createPlatformAdmin();

    await createAdminSchool(admin.id, "Escola do Admin");

    const access = await getUserAccess(admin.id);
    expect(access).toMatchObject({
      isPlatformAdmin: true,
      school: { name: "Escola do Admin", status: "APPROVED" },
    });
    expect(getHomePath(access)).toBe("/painel");
    expect(
      await testDb.auditLog.count({
        where: { action: "SCHOOL_CREATED_BY_ADMIN", actorUserId: admin.id },
      }),
    ).toBe(1);
    expect(await testDb.emailOutbox.count()).toBe(0);
  });

  it("é uma só por conta", async () => {
    const { user: admin } = await createPlatformAdmin();
    await createAdminSchool(admin.id, "Primeira");

    await expect(createAdminSchool(admin.id, "Segunda")).rejects.toThrow("já tem uma escola");
    expect(await testDb.school.count()).toBe(1);
  });

  it("não serve para quem não é administrador", async () => {
    const { user } = await createManager({ schoolStatus: "REJECTED" });

    await expect(createAdminSchool(user.id, "Escola Aprovada Sozinha")).rejects.toThrow(
      "Só o administrador",
    );
    expect(await testDb.school.count({ where: { status: "APPROVED" } })).toBe(0);
  });
});
