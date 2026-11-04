import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createManager,
  createPlatformAdmin,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { idleState } from "@/lib/action-state";
import { auth } from "@/lib/auth/auth";
import { updateProfileAction } from "./actions";

const request = vi.hoisted(() => ({ headers: new Headers() }));

vi.mock("next/headers", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  headers: async () => request.headers,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

async function signInAs(email: string, password: string) {
  const response = await auth.handler(
    new Request("http://localhost:3000/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password }),
    }),
  );
  request.headers = new Headers({ cookie: String(response.headers.get("set-cookie")) });
}

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

describe("dados da conta", () => {
  beforeEach(async () => {
    await resetDatabase();
    request.headers = new Headers();
  });

  it("leva quem não entrou ao login, sem alterar nada", async () => {
    await expect(updateProfileAction(idleState, formData({ name: "Ninguém" }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
  });

  it("o gestor altera o próprio nome e o da escola", async () => {
    const { user, school, password } = await createManager();
    await signInAs(user.email, password);

    const state = await updateProfileAction(
      idleState,
      formData({ name: "Nome Novo", schoolName: "Escola Renomeada", email: "outro@example.com" }),
    );

    expect(state).toEqual({ status: "success", message: "Dados salvos." });
    const updated = await testDb.user.findUniqueOrThrow({ where: { id: user.id } });
    expect(updated).toMatchObject({ name: "Nome Novo", email: user.email });
    expect((await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).name).toBe(
      "Escola Renomeada",
    );
  });

  it("devolve o erro de cada campo e não salva nada", async () => {
    const { user, school, password } = await createManager({ schoolName: "Escola Original" });
    await signInAs(user.email, password);

    const state = await updateProfileAction(idleState, formData({ name: "A", schoolName: "B" }));

    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { name: expect.any(String), schoolName: expect.any(String) },
    });
    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe(user.name);
    expect((await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).name).toBe(
      "Escola Original",
    );
  });

  it("recusa quebra de linha, porque o nome da escola vai nos e-mails", async () => {
    const { user, password } = await createManager();
    await signInAs(user.email, password);

    const state = await updateProfileAction(
      idleState,
      formData({ name: "Gestora", schoolName: "Escola\nBcc: alguem@example.com" }),
    );

    expect(state.status).toBe("error");
  });

  it("só renomeia a escola de quem está logado", async () => {
    const { school: other } = await createManager({ schoolName: "Escola de Outra Pessoa" });
    const { user, password } = await createManager();
    await signInAs(user.email, password);

    await updateProfileAction(
      idleState,
      formData({ name: "Gestora", schoolName: "Nome Trocado", schoolId: other.id }),
    );

    expect((await testDb.school.findUniqueOrThrow({ where: { id: other.id } })).name).toBe(
      "Escola de Outra Pessoa",
    );
  });

  it("não deixa um gestor pendente renomear a escola", async () => {
    const { user, school, password } = await createManager({
      schoolStatus: "PENDING",
      schoolName: "Escola Pendente",
    });
    await signInAs(user.email, password);

    await expect(
      updateProfileAction(idleState, formData({ name: "Gestora", schoolName: "Outro Nome" })),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect((await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).name).toBe(
      "Escola Pendente",
    );
  });

  it("o administrador sem escola altera só o nome, e não cria escola pelo formulário", async () => {
    const { user, password } = await createPlatformAdmin();
    await signInAs(user.email, password);

    const state = await updateProfileAction(idleState, formData({ name: "Administração Nova" }));
    await expect(
      updateProfileAction(idleState, formData({ name: "Outro", schoolName: "Escola Sorrateira" })),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(state.status).toBe("success");
    expect((await testDb.user.findUniqueOrThrow({ where: { id: user.id } })).name).toBe(
      "Administração Nova",
    );
    expect(await testDb.school.count()).toBe(0);
  });
});
