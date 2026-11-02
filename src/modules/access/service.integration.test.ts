import { beforeEach, describe, expect, it } from "vitest";
import {
  createManager,
  createPlatformAdmin,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { getUserAccess } from "./service";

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
