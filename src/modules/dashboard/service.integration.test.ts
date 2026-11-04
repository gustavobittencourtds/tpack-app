import { beforeEach, describe, expect, it } from "vitest";
import { createManager, createTeachers, resetDatabase, testDb } from "@tests/support/factories";
import { daysUntil, getDashboard } from "./service";

const DAY = 86_400_000;

async function round(schoolId: string, closesInDays: number, number: number, status = "OPEN") {
  const instrument = await testDb.instrument.findFirstOrThrow();
  return testDb.round.create({
    data: {
      schoolId,
      instrumentId: instrument.id,
      number,
      status: status as "OPEN" | "CLOSED",
      openedAt: new Date(),
      closesAt: new Date(Date.now() + closesInDays * DAY),
    },
  });
}

beforeEach(resetDatabase);

describe("painel", () => {
  it("resume as rodadas abertas, as pendências e o que precisa de atenção", async () => {
    const { school } = await createManager();
    const teachers = await createTeachers(school.id, 4);
    const soon = await round(school.id, 2, 1);
    const later = await round(school.id, 20, 2);
    await round(school.id, -1, 3, "CLOSED");

    for (const [index, teacher] of teachers.entries()) {
      const invitation = await testDb.invitation.create({
        data: {
          roundId: index < 3 ? soon.id : later.id,
          schoolId: school.id,
          teacherId: teacher.id,
          deliveryStatus: index === 1 ? "FAILED" : "SENT",
        },
      });
      if (index === 0) {
        await testDb.submission.create({
          data: { invitationId: invitation.id, status: "SUBMITTED", submittedAt: new Date() },
        });
      }
    }

    const dashboard = await getDashboard(school.id);

    expect(dashboard).toMatchObject({
      teacherCount: 4,
      openCount: 2,
      responseRate: 25,
      pendingResponses: 3,
      failedEmails: 1,
    });
    expect(dashboard.openRounds.map((item) => item.id)).toEqual([soon.id, later.id]);
    expect(dashboard.attention.map((item) => item.kind)).toEqual(["failed", "deadline"]);
    expect(dashboard.attention[1]?.text).toContain(
      "encerra em 2 dias, faltam 2 professores responder",
    );
    expect(dashboard.recentClosed).toHaveLength(1);
  });

  it("sem rodadas, indica o primeiro passo", async () => {
    const { school } = await createManager();

    expect(await getDashboard(school.id)).toMatchObject({
      hasRounds: false,
      responseRate: null,
      teacherCount: 0,
      attention: [],
    });
  });

  it("não mistura dados de outra escola", async () => {
    const { school } = await createManager();
    const other = await createManager();
    await round(other.school.id, 2, 1);

    expect((await getDashboard(school.id)).openCount).toBe(0);
  });

  it("conta os dias que faltam, arredondando para cima", () => {
    const now = new Date("2030-01-01T12:00:00Z");

    expect(daysUntil(new Date("2030-01-01T18:00:00Z"), now)).toBe(1);
    expect(daysUntil(new Date("2030-01-03T12:00:00Z"), now)).toBe(2);
    expect(daysUntil(new Date("2029-12-31T12:00:00Z"), now)).toBe(0);
  });
});
