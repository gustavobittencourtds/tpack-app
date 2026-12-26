import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, extractLink, readEmails } from "@tests/support/emails";
import { addManager, createManager, resetDatabase, testDb } from "@tests/support/factories";
import { idleState } from "@/lib/action-state";
import { auth } from "@/lib/auth/auth";
import {
  acceptManagerInviteAction,
  cancelManagerInviteAction,
  inviteManagerAction,
  removeManagerAction,
  resendManagerInviteAction,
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

function lastToken() {
  const link = extractLink(String(readEmails().at(-1)?.text), /http\S+\/convite\?token=\S+/);
  return String(link.split("token=")[1]);
}

const GUEST = "convidada@example.com";
const invite = (inviteEmail: string, extra: Record<string, string> = {}) =>
  inviteManagerAction(idleState, formData({ inviteEmail, ...extra }));

beforeEach(async () => {
  await resetDatabase();
  clearEmails();
  request.headers = new Headers();
});

describe("ações da gestão", () => {
  it("levam ao login quem não entrou, e não funcionam em escola pendente", async () => {
    const { school, user } = await createManager();
    const { user: colleague } = await addManager(school.id);
    const remove = () => removeManagerAction(idleState, formData({ userId: colleague.id }));

    await expect(invite(GUEST)).rejects.toThrow("NEXT_REDIRECT");
    await expect(remove()).rejects.toThrow("NEXT_REDIRECT");

    const pending = await createManager({ schoolStatus: "PENDING" });
    await signInAs(pending.user.email, pending.password);
    await expect(invite(GUEST)).rejects.toThrow("NEXT_REDIRECT");
    await expect(remove()).rejects.toThrow("NEXT_REDIRECT");

    expect(await testDb.managerInvite.count()).toBe(0);
    expect(await testDb.schoolMember.count({ where: { schoolId: school.id } })).toBe(2);
    expect(user.id).not.toBe(colleague.id);
  });

  it("convidam para a escola de quem está logado, ignorando a do formulário", async () => {
    const { school, user, password } = await createManager();
    const other = await createManager();
    await signInAs(user.email, password);

    const state = await invite(` ${GUEST.toUpperCase()} `, { schoolId: other.school.id });

    expect(state).toEqual({
      status: "success",
      message: `Convite enviado para ${GUEST}. Ele vale por 7 dias.`,
    });
    expect(await testDb.managerInvite.findFirstOrThrow()).toMatchObject({
      schoolId: school.id,
      email: GUEST,
      invitedById: user.id,
    });
  });

  it("devolvem o erro no campo", async () => {
    const { user, password } = await createManager();
    await signInAs(user.email, password);

    expect(await invite("sem-arroba")).toMatchObject({
      status: "error",
      fieldErrors: { inviteEmail: "Informe um e-mail válido." },
    });
    expect(await testDb.managerInvite.count()).toBe(0);
  });

  it("quem foi removido perde o acesso no pedido seguinte, com a sessão ainda aberta", async () => {
    const { school, user } = await createManager();
    const { user: colleague, password } = await addManager(school.id);
    await signInAs(colleague.email, password);
    await testDb.schoolMember.delete({ where: { userId: colleague.id } });

    await expect(invite(GUEST)).rejects.toThrow("NEXT_REDIRECT");
    await expect(removeManagerAction(idleState, formData({ userId: user.id }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(await testDb.schoolMember.count({ where: { schoolId: school.id } })).toBe(1);
  });

  it("não alcançam pessoas nem convites de outra escola", async () => {
    const { user, password } = await createManager();
    const other = await createManager();
    await signInAs(other.user.email, other.password);
    await invite(GUEST);
    const { id: inviteId } = await testDb.managerInvite.findFirstOrThrow();
    await signInAs(user.email, password);

    const states = [
      await resendManagerInviteAction(idleState, formData({ inviteId })),
      await cancelManagerInviteAction(idleState, formData({ inviteId })),
      await removeManagerAction(idleState, formData({ userId: other.user.id })),
    ];

    expect(states.map(({ status }) => status)).toEqual(["error", "error", "error"]);
    expect(await testDb.managerInvite.count()).toBe(1);
    expect(await testDb.schoolMember.count()).toBe(2);
  });
});

describe("aceitar pelo link", () => {
  async function invitedToken() {
    const { user, password } = await createManager();
    await signInAs(user.email, password);
    await invite(GUEST);
    request.headers = new Headers();
    return lastToken();
  }
  const fields = {
    name: "Pessoa Convidada",
    password: "senha-da-convidada-1",
    confirmPassword: "senha-da-convidada-1",
  };

  it("valida os campos antes de criar a conta", async () => {
    const token = await invitedToken();

    const state = await acceptManagerInviteAction(
      idleState,
      formData({ token, name: "A", password: "curta", confirmPassword: "outra" }),
    );

    expect(state).toMatchObject({
      status: "error",
      fieldErrors: { name: expect.any(String), password: expect.any(String) },
    });
    expect(await testDb.managerInvite.count()).toBe(1);
  });

  it("usa o e-mail do convite, nunca o do formulário, e não concede privilégios", async () => {
    const token = await invitedToken();

    const state = await acceptManagerInviteAction(
      idleState,
      formData({ token, ...fields, email: "outra@example.com", isPlatformAdmin: "true" }),
    );

    expect(state.status).toBe("success");
    expect(await testDb.user.count({ where: { email: "outra@example.com" } })).toBe(0);
    expect(await testDb.user.findUniqueOrThrow({ where: { email: GUEST } })).toMatchObject({
      isPlatformAdmin: false,
    });
  });

  it("recusa link inventado e limita as tentativas", async () => {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const state = await acceptManagerInviteAction(
        idleState,
        formData({ token: "falso.abc", ...fields }),
      );
      expect(state).toMatchObject({
        status: "error",
        message: expect.stringContaining("não vale"),
      });
    }

    expect(
      await acceptManagerInviteAction(idleState, formData({ token: "falso.abc", ...fields })),
    ).toMatchObject({ message: expect.stringContaining("Muitas tentativas") });
  });
});
