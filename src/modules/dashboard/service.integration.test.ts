import { beforeEach, describe, expect, it } from "vitest";
import { createManager, createTeachers, resetDatabase, testDb } from "@tests/support/factories";
import { parseDeadline, toDateInputValue } from "@/modules/rounds/schemas";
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

  it("não conta falhas nem envios pendentes de rodadas encerradas", async () => {
    const { school } = await createManager();
    const teachers = await createTeachers(school.id, 2);
    const closed = await round(school.id, 5, 1, "CLOSED");
    const expired = await round(school.id, -1, 2);

    for (const [index, item] of [closed, expired].entries()) {
      const invitation = await testDb.invitation.create({
        data: {
          roundId: item.id,
          schoolId: school.id,
          teacherId: String(teachers[index]?.id),
          deliveryStatus: "FAILED",
        },
      });
      await testDb.emailOutbox.create({
        data: {
          type: "ROUND_INVITATION",
          schoolId: school.id,
          invitationId: invitation.id,
          recipient: "professor@example.com",
          payload: {},
        },
      });
    }

    expect(await getDashboard(school.id)).toMatchObject({
      failedEmails: 0,
      pendingEmails: 0,
      attention: [],
    });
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

  it("conta os dias pelo calendário de Brasília, até o fim do dia do prazo", () => {
    const endOf = (day: string) => parseDeadline(day) as Date;
    const morning = new Date("2030-03-15T09:00:00-03:00");
    // Em UTC já é dia 16.
    const night = new Date("2030-03-15T22:30:00-03:00");

    for (const now of [morning, night]) {
      expect(daysUntil(endOf("2030-03-15"), now)).toBe(0);
      expect(daysUntil(endOf("2030-03-16"), now)).toBe(1);
      expect(daysUntil(endOf("2030-03-18"), now)).toBe(3);
      expect(daysUntil(endOf("2030-04-01"), now)).toBe(17);
      expect(daysUntil(endOf("2030-03-14"), now)).toBe(0);
    }
  });

  it("no último dia, avisa que a rodada encerra hoje", async () => {
    const { school } = await createManager();
    const [teacher] = await createTeachers(school.id, 1);
    const last = await round(school.id, 0, 1);
    await testDb.round.update({
      where: { id: last.id },
      data: { closesAt: parseDeadline(toDateInputValue(new Date())) as Date },
    });
    await testDb.invitation.create({
      data: { roundId: last.id, schoolId: school.id, teacherId: String(teacher?.id) },
    });

    const dashboard = await getDashboard(school.id);

    expect(dashboard.openRounds[0]?.daysLeft).toBe(0);
    expect(dashboard.attention[0]?.text).toContain("encerra hoje, falta 1 professor responder");
  });
});
