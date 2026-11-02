import { beforeEach, describe, expect, it } from "vitest";
import { clearEmails, readEmails } from "@tests/support/emails";
import { resetDatabase, testDb } from "@tests/support/factories";
import { deliverEmail, enqueueEmail, retryFailedPlatformEmails } from "./service";

async function enqueue() {
  return enqueueEmail(testDb, {
    type: "SCHOOL_REJECTED",
    recipient: "gestor@example.com",
    payload: { schoolName: "Escola A" },
  });
}

describe("fila de e-mails", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
  });

  it("envia e marca como enviado", async () => {
    const id = await enqueue();

    await deliverEmail(id);

    const row = await testDb.emailOutbox.findUniqueOrThrow({ where: { id } });
    expect(row.status).toBe("SENT");
    expect(row.sentAt).not.toBeNull();
    expect(readEmails().map((email) => email.to)).toEqual(["gestor@example.com"]);
  });

  it("não envia em duplicidade em execuções simultâneas", async () => {
    const id = await enqueue();

    await Promise.all([deliverEmail(id), deliverEmail(id), deliverEmail(id)]);

    expect(readEmails()).toHaveLength(1);
  });

  it("não reenvia o que já foi enviado", async () => {
    const id = await enqueue();

    await deliverEmail(id);
    await deliverEmail(id);

    expect(readEmails()).toHaveLength(1);
  });

  it("tenta de novo os que falharam, até o limite", async () => {
    const id = await enqueue();
    await testDb.emailOutbox.update({ where: { id }, data: { status: "FAILED", attempts: 1 } });
    const exhausted = await enqueue();
    await testDb.emailOutbox.update({
      where: { id: exhausted },
      data: { status: "FAILED", attempts: 5 },
    });

    expect(await retryFailedPlatformEmails()).toBe(1);

    expect((await testDb.emailOutbox.findUniqueOrThrow({ where: { id } })).status).toBe("SENT");
    expect((await testDb.emailOutbox.findUniqueOrThrow({ where: { id: exhausted } })).status).toBe(
      "FAILED",
    );
  });
});
