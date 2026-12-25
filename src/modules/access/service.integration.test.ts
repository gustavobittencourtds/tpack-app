import { beforeEach, describe, expect, it } from "vitest";
import {
  createManager,
  createPlatformAdmin,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { getHomePath, getUserAccess, promotePlatformAdmin } from "./service";

describe("promotePlatformAdmin", () => {
  beforeEach(resetDatabase);

  it("promove uma conta existente sem alterar o nome nem a senha", async () => {
    const { user } = await createManager();

    await promotePlatformAdmin(user.email.toUpperCase(), "Outro nome");

    const updated = await testDb.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated.isPlatformAdmin).toBe(true);
    expect(updated.name).toBe(user.name);
    expect(await testDb.account.count({ where: { userId: user.id } })).toBe(1);
  });

  it("cria uma conta nova sem senha", async () => {
    const user = await promotePlatformAdmin(" Nova@Example.com ", "Pessoa");

    expect(user.email).toBe("nova@example.com");
    expect(await testDb.account.count({ where: { userId: user.id } })).toBe(0);
  });
});

describe("getUserAccess", () => {
  beforeEach(resetDatabase);

  it("devolve a escola do gestor com o status atual", async () => {
    const { user, school } = await createManager({ schoolStatus: "APPROVED" });

    expect(await getUserAccess(user.id)).toEqual({
      isPlatformAdmin: false,
      school: { id: school.id, name: school.name, status: "APPROVED" },
    });
  });

  it("identifica escola pendente", async () => {
    const { user } = await createManager({ schoolStatus: "PENDING" });

    expect((await getUserAccess(user.id)).school?.status).toBe("PENDING");
  });

  it("tira o gestor de uma escola suspensa da área da escola", async () => {
    const { user } = await createManager({ schoolStatus: "SUSPENDED" });

    expect(getHomePath(await getUserAccess(user.id))).toBe("/aguardando-aprovacao");
  });

  it("identifica administrador da plataforma, sem escola", async () => {
    const { user } = await createPlatformAdmin();

    expect(await getUserAccess(user.id)).toEqual({ isPlatformAdmin: true, school: null });
  });

  it("não concede acesso a usuário inexistente", async () => {
    expect(await getUserAccess("inexistente")).toEqual({ isPlatformAdmin: false, school: null });
  });

  it("impede que um usuário pertença a duas escolas", async () => {
    const first = await createManager();
    const second = await createManager();

    await expect(
      testDb.schoolMember.create({ data: { userId: first.user.id, schoolId: second.school.id } }),
    ).rejects.toThrow();
  });
});
