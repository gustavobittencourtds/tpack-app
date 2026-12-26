import { beforeEach, describe, expect, it } from "vitest";
import { clearEmails, readEmails } from "@tests/support/emails";
import { createOpenInvitation, resetDatabase, testDb } from "@tests/support/factories";
import { GET } from "./route";

const DAY_MS = 86_400_000;

function call(authorization?: string) {
  const headers = authorization ? { authorization } : undefined;
  return GET(new Request("http://localhost:3000/api/cron/lembretes", { headers }));
}

describe("rota dos lembretes automáticos", () => {
  beforeEach(async () => {
    await resetDatabase();
    clearEmails();
    const { round, invitation } = await createOpenInvitation();
    await testDb.round.update({
      where: { id: round.id },
      data: {
        autoReminders: true,
        openedAt: new Date(Date.now() - 10 * DAY_MS),
        closesAt: new Date(Date.now() + DAY_MS),
      },
    });
    await testDb.invitation.update({
      where: { id: invitation.id },
      data: { lastSentAt: new Date(Date.now() - 10 * DAY_MS) },
    });
  });

  it("recusa quem não tem o segredo, sem enviar nada", async () => {
    for (const authorization of [undefined, "Bearer errado", "Bearer", process.env.CRON_SECRET]) {
      expect((await call(authorization)).status).toBe(401);
    }
    expect(readEmails()).toHaveLength(0);
  });

  it("com o segredo, envia e responde só com as quantidades", async () => {
    const response = await call(`Bearer ${process.env.CRON_SECRET}`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ queued: 1, processed: 1, waiting: 0 });
    expect(readEmails()).toHaveLength(1);
  });
});
