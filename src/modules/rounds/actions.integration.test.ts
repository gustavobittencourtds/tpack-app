import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, readEmails } from "@tests/support/emails";
import { createManager, createTeachers, resetDatabase, testDb } from "@tests/support/factories";
import { idleState } from "@/lib/action-state";
import { auth } from "@/lib/auth/auth";
import {
  cancelInvitationAction,
  closeRoundAction,
  deleteDraftAction,
  extendRoundAction,
  processEmailsAction,
  remindPendingAction,
  resendInvitationAction,
  saveRoundAction,
  setAutoRemindersAction,
} from "./actions";
import { toDateInputValue } from "./schemas";
import { openRound, saveDraftRound } from "./service";

const request = vi.hoisted(() => ({ headers: new Headers() }));

vi.mock("next/headers", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  headers: async () => request.headers,
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const FUTURE = new Date(Date.now() + 7 * 86_400_000);
const FUTURE_INPUT = toDateInputValue(FUTURE);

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

function formData(values: Record<string, string | string[]>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    for (const item of [value].flat()) data.append(key, item);
  }
  return data;
}

async function foreignOpenRound() {
  const { user, school } = await createManager();
  const [teacher] = await createTeachers(school.id, 1);
  const roundId = await saveDraftRound(school.id, user.id, {
    title: null,
    closesAt: FUTURE,
    inviteMessage: null,
    autoReminders: false,
    teacherIds: [String(teacher?.id)],
  });
  await openRound(school.id, user.id, roundId);
  const invitation = await testDb.invitation.findFirstOrThrow({ where: { roundId } });
  return { roundId, invitationId: invitation.id };
}

beforeEach(async () => {
  await resetDatabase();
  clearEmails();
  request.headers = new Headers();
});

describe("permissões", () => {
  it("levam quem não entrou ao login, sem alterar nada", async () => {
    const { roundId } = await foreignOpenRound();

    await expect(closeRoundAction(idleState, formData({ roundId }))).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    await expect(processEmailsAction(roundId)).rejects.toThrow("NEXT_REDIRECT");

    expect((await testDb.round.findUniqueOrThrow({ where: { id: roundId } })).status).toBe("OPEN");
    expect(readEmails()).toHaveLength(0);
  });

  it("não funcionam para escola pendente", async () => {
    const { user, password } = await createManager({ schoolStatus: "PENDING" });
    await signInAs(user.email, password);

    await expect(
      saveRoundAction(idleState, formData({ closesAt: FUTURE_INPUT, teacherIds: [] })),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect(await testDb.round.count()).toBe(0);
  });

  it("não alcançam rodadas e convites de outra escola", async () => {
    const { roundId, invitationId } = await foreignOpenRound();
    const { user, password } = await createManager();
    await signInAs(user.email, password);

    const round = formData({ roundId });
    const invitation = formData({ invitationId });

    expect((await closeRoundAction(idleState, round)).status).toBe("error");
    expect(
      (await extendRoundAction(idleState, formData({ roundId, closesAt: FUTURE_INPUT }))).status,
    ).toBe("error");
    expect((await remindPendingAction(idleState, round)).status).toBe("error");
    expect((await deleteDraftAction(idleState, round)).status).toBe("error");
    expect(
      (await setAutoRemindersAction(idleState, formData({ roundId, enabled: "1" }))).status,
    ).toBe("error");
    expect((await cancelInvitationAction(idleState, invitation)).status).toBe("error");
    expect((await resendInvitationAction(idleState, invitation)).status).toBe("error");
    expect(await processEmailsAction(roundId)).toMatchObject({ processed: 0 });

    expect(await testDb.invitation.findUnique({ where: { id: invitationId } })).toMatchObject({
      cancelledAt: null,
      tokenVersion: 1,
    });
    expect(readEmails()).toHaveLength(0);
  });

  it("ignoram escola vinda do formulário", async () => {
    const { user, school, password } = await createManager();
    const other = await createManager();
    await signInAs(user.email, password);

    await expect(
      saveRoundAction(
        idleState,
        formData({ closesAt: FUTURE_INPUT, schoolId: other.school.id, teacherIds: [] }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");

    expect((await testDb.round.findFirstOrThrow()).schoolId).toBe(school.id);
  });
});

describe("salvar e enviar", () => {
  async function signedIn() {
    const { user, school, password } = await createManager();
    const teachers = await createTeachers(school.id, 2);
    await signInAs(user.email, password);
    return { schoolId: school.id, teacherIds: teachers.map((teacher) => teacher.id) };
  }

  it("não envia sem professores, mas permite salvar o rascunho", async () => {
    await signedIn();

    const state = await saveRoundAction(
      idleState,
      formData({ closesAt: FUTURE_INPUT, intent: "send" }),
    );

    expect(state).toMatchObject({
      fieldErrors: { teacherIds: "Escolha pelo menos um professor." },
    });
    expect(await testDb.round.count()).toBe(0);

    await expect(
      saveRoundAction(idleState, formData({ closesAt: FUTURE_INPUT, intent: "draft" })),
    ).rejects.toThrow("NEXT_REDIRECT");
    expect((await testDb.round.findFirstOrThrow()).status).toBe("DRAFT");
  });

  it("recusa data passada", async () => {
    const { teacherIds } = await signedIn();

    const state = await saveRoundAction(
      idleState,
      formData({ closesAt: "2020-01-01", intent: "send", teacherIds }),
    );

    expect(state).toMatchObject({ fieldErrors: { closesAt: expect.any(String) } });
  });

  it("enviar abre a rodada e coloca os e-mails na fila, sem mandar ainda", async () => {
    const { teacherIds } = await signedIn();

    await expect(
      saveRoundAction(
        idleState,
        formData({ closesAt: FUTURE_INPUT, intent: "send", title: "Início", teacherIds }),
      ),
    ).rejects.toThrow("NEXT_REDIRECT");

    const round = await testDb.round.findFirstOrThrow();
    expect(round).toMatchObject({ status: "OPEN", number: 1, title: "Início" });
    expect(await testDb.emailOutbox.count({ where: { status: "PENDING" } })).toBe(2);

    expect(await processEmailsAction(round.id)).toMatchObject({ processed: 2, remaining: 0 });
    expect(readEmails()).toHaveLength(2);
  });
});
