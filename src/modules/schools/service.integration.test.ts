import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, readEmails } from "@tests/support/emails";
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
  registerSchool,
  rejectSchool,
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

// Os avisos saem em segundo plano. Sem esperar por eles, o de um teste chegaria à caixa de e-mails
// já limpa do teste seguinte.
afterEach(async () => {
  await vi.waitFor(
    async () => {
      const waiting = await testDb.emailOutbox.count({
        where: { status: { in: ["PENDING", "SENDING"] } },
      });
      expect(waiting).toBe(0);
    },
    { timeout: 5_000 },
  );
});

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
    expect((await signIn(input.email, input.password)).status).toBe(200);
    expect(await testDb.auditLog.count({ where: { action: "SCHOOL_REQUESTED" } })).toBe(1);
  });

  it("nunca guarda a senha em texto puro", async () => {
    await registerSchool(input);

    const account = await testDb.account.findFirstOrThrow();
    expect(account.password).not.toContain(input.password);
  });

  it("avisa os administradores", async () => {
    const { user: admin } = await createPlatformAdmin();

    await registerSchool(input);

    await vi.waitFor(() => {
      expect(readEmails().map((email) => email.to)).toEqual([admin.email]);
    });
    expect(readEmails()[0]?.text).toContain("Escola Nova");
    expect(readEmails()[0]?.text).toContain("http://localhost:3000/admin");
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

    await expect(rejectSchool(school.id, admin.id)).rejects.toThrow("já foi analisada");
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
    expect(pending[0]?.managerEmail).toContain("@example.com");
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
