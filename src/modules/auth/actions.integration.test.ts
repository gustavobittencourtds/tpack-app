import { beforeEach, describe, expect, it } from "vitest";
import { createEmailVerificationToken } from "better-auth/api";
import { createManager, resetDatabase, testDb } from "@tests/support/factories";
import { idleState } from "@/lib/action-state";
import { env } from "@/lib/env";
import { confirmEmailAction } from "./actions";

function formData(token?: string) {
  const data = new FormData();
  if (token !== undefined) data.set("token", token);
  return data;
}

const isConfirmed = async (id: string) =>
  (await testDb.user.findUniqueOrThrow({ where: { id } })).emailVerified;

describe("confirmação do e-mail pela tela", () => {
  beforeEach(resetDatabase);

  async function unconfirmed(expiresIn?: number, userId?: string) {
    const { user } = await createManager({ emailVerified: false });
    const token = await createEmailVerificationToken(
      env.BETTER_AUTH_SECRET,
      user.email,
      undefined,
      expiresIn,
      { userId: userId ?? user.id },
    );
    return { user, token };
  }

  it("confirma, e repetir não dá erro", async () => {
    const { user, token } = await unconfirmed();

    expect((await confirmEmailAction(idleState, formData(token))).status).toBe("success");
    expect(await isConfirmed(user.id)).toBe(true);
    expect((await confirmEmailAction(idleState, formData(token))).status).toBe("success");
  });

  it("recusa link vencido, de outra conta, vazio ou grande demais", async () => {
    const expired = await unconfirmed(-10);
    const foreign = await unconfirmed(undefined, "outra-conta");

    for (const token of [expired.token, foreign.token, "", undefined, "a".repeat(5_000)]) {
      expect(await confirmEmailAction(idleState, formData(token))).toMatchObject({
        status: "error",
        message: expect.stringContaining("não é válido"),
      });
    }

    expect(await isConfirmed(expired.user.id)).toBe(false);
    expect(await isConfirmed(foreign.user.id)).toBe(false);
  });
});
