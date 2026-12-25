import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createManager,
  createPlatformAdmin,
  resetDatabase,
  testDb,
} from "@tests/support/factories";
import { idleState } from "@/lib/action-state";
import { auth } from "@/lib/auth/auth";
import {
  approveSchoolAction,
  reactivateSchoolAction,
  registerSchoolAction,
  rejectSchoolAction,
  suspendSchoolAction,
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

function formData(values: Record<string, string>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

const registration = {
  schoolName: "Escola Nova",
  name: "Gestora Nova",
  email: "Nova@Example.com",
  password: "uma-senha-segura-123",
  confirmPassword: "uma-senha-segura-123",
};

describe("permissões da análise de solicitações", () => {
  beforeEach(async () => {
    await resetDatabase();
    request.headers = new Headers();
  });

  // Cada conta usa uma escola pendente de outra pessoa como alvo.
  async function pendingSchool() {
    const { school } = await createManager({ schoolStatus: "PENDING" });
    return formData({ schoolId: school.id });
  }

  async function status(data: FormData) {
    const school = await testDb.school.findUniqueOrThrow({
      where: { id: String(data.get("schoolId")) },
    });
    return school.status;
  }

  it("leva quem não entrou ao login, sem alterar nada", async () => {
    const data = await pendingSchool();

    await expect(approveSchoolAction(idleState, data)).rejects.toThrow("NEXT_REDIRECT");

    expect(await status(data)).toBe("PENDING");
  });

  it("não deixa um gestor aprovado aprovar outra escola", async () => {
    const data = await pendingSchool();
    const { user, password } = await createManager({ schoolStatus: "APPROVED" });
    await signInAs(user.email, password);

    await expect(approveSchoolAction(idleState, data)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK");

    expect(await status(data)).toBe("PENDING");
  });

  it("não deixa um gestor pendente aprovar a própria escola", async () => {
    const { user, school, password } = await createManager({ schoolStatus: "PENDING" });
    await signInAs(user.email, password);
    const data = formData({ schoolId: school.id });

    await expect(approveSchoolAction(idleState, data)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK");

    expect(await status(data)).toBe("PENDING");
  });

  it("deixa o administrador aprovar e recusar", async () => {
    const { user, password } = await createPlatformAdmin();
    await signInAs(user.email, password);
    const toApprove = await pendingSchool();
    const toReject = await pendingSchool();

    expect((await approveSchoolAction(idleState, toApprove)).status).toBe("success");
    expect((await rejectSchoolAction(idleState, toReject)).status).toBe("success");

    expect(await status(toApprove)).toBe("APPROVED");
    expect(await status(toReject)).toBe("REJECTED");
  });

  it("mostra erro ao analisar de novo a mesma solicitação", async () => {
    const { user, password } = await createPlatformAdmin();
    await signInAs(user.email, password);
    const data = await pendingSchool();
    await rejectSchoolAction(idleState, data);

    await expect(rejectSchoolAction(idleState, data)).resolves.toEqual({
      status: "error",
      message: "A situação desta escola já mudou.",
    });
  });
});

describe("permissões da suspensão", () => {
  beforeEach(async () => {
    await resetDatabase();
    request.headers = new Headers();
  });

  it("só o administrador suspende e reativa", async () => {
    const { school } = await createManager();
    const data = formData({ schoolId: school.id });
    const status = async () =>
      (await testDb.school.findUniqueOrThrow({ where: { id: school.id } })).status;

    await expect(suspendSchoolAction(idleState, data)).rejects.toThrow("NEXT_REDIRECT");

    const other = await createManager();
    await signInAs(other.user.email, other.password);
    await expect(suspendSchoolAction(idleState, data)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK");
    expect(await status()).toBe("APPROVED");

    const admin = await createPlatformAdmin();
    await signInAs(admin.user.email, admin.password);
    expect((await suspendSchoolAction(idleState, data)).status).toBe("success");
    expect(await status()).toBe("SUSPENDED");

    await signInAs(other.user.email, other.password);
    await expect(reactivateSchoolAction(idleState, data)).rejects.toThrow(
      "NEXT_HTTP_ERROR_FALLBACK",
    );
    expect(await status()).toBe("SUSPENDED");
  });
});

describe("cadastro público", () => {
  beforeEach(async () => {
    await resetDatabase();
    request.headers = new Headers({ "x-forwarded-for": "203.0.113.10" });
  });

  it("normaliza o e-mail", async () => {
    await registerSchoolAction(idleState, formData(registration));

    expect(await testDb.user.count({ where: { email: "nova@example.com" } })).toBe(1);
  });

  it("devolve o erro de cada campo, sem criar nada", async () => {
    const state = await registerSchoolAction(
      idleState,
      formData({
        ...registration,
        schoolName: "A",
        email: "invalido",
        password: "curta",
        confirmPassword: "outra",
      }),
    );

    expect(state).toMatchObject({
      status: "error",
      fieldErrors: {
        schoolName: expect.any(String),
        email: expect.any(String),
        password: expect.any(String),
      },
    });
    expect(await testDb.user.count()).toBe(0);
  });

  it("recusa senhas diferentes", async () => {
    const state = await registerSchoolAction(
      idleState,
      formData({ ...registration, confirmPassword: "outra-senha-segura-123" }),
    );

    expect(state).toMatchObject({
      fieldErrors: { confirmPassword: "As senhas não são iguais." },
    });
  });

  it("recusa quebra de linha no nome", async () => {
    const state = await registerSchoolAction(
      idleState,
      formData({ ...registration, schoolName: "Escola\nBcc: alguem@example.com" }),
    );

    expect(state.status).toBe("error");
    expect(await testDb.school.count()).toBe(0);
  });

  it("responde igual para e-mail novo e já cadastrado", async () => {
    const first = await registerSchoolAction(idleState, formData(registration));
    const second = await registerSchoolAction(idleState, formData(registration));

    expect(second).toEqual(first);
    expect(first.status).toBe("success");
  });

  it("ignora tentativas de definir privilégios pelo formulário", async () => {
    await registerSchoolAction(
      idleState,
      formData({ ...registration, isPlatformAdmin: "true", status: "APPROVED" }),
    );

    const user = await testDb.user.findUniqueOrThrow({ where: { email: "nova@example.com" } });
    expect(user.isPlatformAdmin).toBe(false);
    expect((await testDb.school.findFirstOrThrow()).status).toBe("PENDING");
  });

  it("limita as solicitações por endereço", async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await registerSchoolAction(
        idleState,
        formData({ ...registration, email: `pessoa${attempt}@example.com` }),
      );
    }

    const blocked = await registerSchoolAction(
      idleState,
      formData({ ...registration, email: "outra@example.com" }),
    );

    expect(blocked.status).toBe("error");
    expect(await testDb.user.count({ where: { email: "outra@example.com" } })).toBe(0);
  });
});
