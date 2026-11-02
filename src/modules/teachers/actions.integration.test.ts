import { beforeEach, describe, expect, it, vi } from "vitest";
import { createManager, resetDatabase, testDb } from "@tests/support/factories";
import { idleState } from "@/lib/action-state";
import { auth } from "@/lib/auth/auth";
import {
  archiveTeacherAction,
  confirmImportAction,
  createTeacherAction,
  deleteTeacherAction,
  previewImportAction,
  updateTeacherAction,
} from "./actions";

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

function formData(values: Record<string, string | File>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

function csvFile(content: string) {
  return new File([content], "professores.csv", { type: "text/csv" });
}

const teacher = { name: "Ana Lima", email: "ana@example.com", area: "", stage: "" };

async function teacherOf(schoolId: string) {
  return testDb.teacher.create({
    data: { schoolId, name: "Pessoa de Outra Escola", email: "outra@example.com" },
  });
}

describe("ações de professores", () => {
  beforeEach(async () => {
    await resetDatabase();
    request.headers = new Headers();
  });

  it("levam quem não entrou ao login", async () => {
    const data = formData(teacher);

    await expect(createTeacherAction(idleState, data)).rejects.toThrow("NEXT_REDIRECT");
    await expect(previewImportAction({ status: "idle" }, data)).rejects.toThrow("NEXT_REDIRECT");

    expect(await testDb.teacher.count()).toBe(0);
  });

  it("não funcionam para escola pendente", async () => {
    const { user, password } = await createManager({ schoolStatus: "PENDING" });
    await signInAs(user.email, password);

    await expect(createTeacherAction(idleState, formData(teacher))).rejects.toThrow(
      "NEXT_REDIRECT",
    );

    expect(await testDb.teacher.count()).toBe(0);
  });

  it("usam a escola da sessão, ignorando o que vem do formulário", async () => {
    const { user, school, password } = await createManager();
    const { school: otherSchool } = await createManager();
    await signInAs(user.email, password);

    await expect(
      createTeacherAction(idleState, formData({ ...teacher, schoolId: otherSchool.id })),
    ).rejects.toThrow("NEXT_REDIRECT");

    const created = await testDb.teacher.findFirstOrThrow();
    expect(created.schoolId).toBe(school.id);
  });

  it("não alteram professor de outra escola", async () => {
    const { user, password } = await createManager();
    const { school: otherSchool } = await createManager();
    const target = await teacherOf(otherSchool.id);
    await signInAs(user.email, password);

    const update = await updateTeacherAction(
      idleState,
      formData({ ...teacher, teacherId: target.id }),
    );
    const archive = await archiveTeacherAction(idleState, formData({ teacherId: target.id }));

    expect(update).toMatchObject({ status: "error", message: "Professor não encontrado." });
    expect(archive).toMatchObject({ status: "error", message: "Professor não encontrado." });
    const unchanged = await testDb.teacher.findUniqueOrThrow({ where: { id: target.id } });
    expect(unchanged.name).toBe("Pessoa de Outra Escola");
    expect(unchanged.archivedAt).toBeNull();
  });

  it("não excluem professor de outra escola, mesmo arquivado", async () => {
    const { user, password } = await createManager();
    const { school: otherSchool } = await createManager();
    const target = await teacherOf(otherSchool.id);
    await testDb.teacher.update({ where: { id: target.id }, data: { archivedAt: new Date() } });
    await signInAs(user.email, password);

    const result = await deleteTeacherAction(idleState, formData({ teacherId: target.id }));

    expect(result.status).toBe("error");
    expect(await testDb.teacher.count({ where: { id: target.id } })).toBe(1);
  });

  it("mostram o erro de e-mail repetido no campo", async () => {
    const { user, school, password } = await createManager();
    await testDb.teacher.create({
      data: { schoolId: school.id, name: "Ana", email: teacher.email },
    });
    await signInAs(user.email, password);

    const state = await createTeacherAction(idleState, formData(teacher));

    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { email: "Já existe um professor com este e-mail nesta escola." },
    });
  });

  it("recusam área fora da lista", async () => {
    const { user, password } = await createManager();
    await signInAs(user.email, password);

    const state = await createTeacherAction(idleState, formData({ ...teacher, area: "INVALIDA" }));

    expect(state).toMatchObject({ fieldErrors: { area: "Escolha uma área da lista." } });
  });
});

describe("importação por arquivo", () => {
  beforeEach(async () => {
    await resetDatabase();
    request.headers = new Headers();
  });

  async function signedInSchool() {
    const { user, school, password } = await createManager();
    await signInAs(user.email, password);
    return school.id;
  }

  it("a prévia não grava e a confirmação grava na escola da sessão", async () => {
    const schoolId = await signedInSchool();
    const file = csvFile("nome,email\nAna Lima,ana@example.com\nX,invalido");

    const preview = await previewImportAction({ status: "idle" }, formData({ file }));
    expect(preview).toMatchObject({ status: "ready", preview: { newCount: 1, invalidCount: 1 } });
    expect(await testDb.teacher.count()).toBe(0);

    const result = await confirmImportAction({ status: "idle" }, formData({ file }));
    expect(result).toEqual({ status: "done", created: 1, ignored: 1 });
    expect(await testDb.teacher.count({ where: { schoolId } })).toBe(1);
  });

  it("recusa envio sem arquivo", async () => {
    await signedInSchool();

    const state = await previewImportAction({ status: "idle" }, formData({ file: "texto" }));

    expect(state).toEqual({ status: "error", message: "Escolha um arquivo CSV." });
  });

  it("recusa arquivo grande demais, sem processar", async () => {
    await signedInSchool();
    const file = csvFile(`nome,email\n${"x".repeat(600 * 1024)}`);

    const state = await confirmImportAction({ status: "idle" }, formData({ file }));

    expect(state.status).toBe("error");
    expect(await testDb.teacher.count()).toBe(0);
  });

  it("devolve o erro de colunas ausentes", async () => {
    await signedInSchool();

    const state = await previewImportAction(
      { status: "idle" },
      formData({ file: csvFile("a,b\n1,2") }),
    );

    expect(state).toMatchObject({ status: "error", message: expect.stringContaining("colunas") });
  });
});
