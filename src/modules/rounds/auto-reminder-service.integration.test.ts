import { beforeEach, describe, expect, it, vi } from "vitest";
import { clearEmails, readEmails } from "@tests/support/emails";
import { createManager, createTeachers, resetDatabase, testDb } from "@tests/support/factories";
import * as emailService from "@/modules/email/service";
import { runAutoReminders } from "./auto-reminder-service";
import { parseDeadline, toDateInputValue } from "./schemas";
import {
  getRoundDetail,
  openRound,
  processRoundEmails,
  remindAutomatically,
  saveDraftRound,
} from "./service";

const DAY_MS = 86_400_000;
const inDays = (days: number) => new Date(Date.now() + days * DAY_MS);

/** Rodada enviada há 10 dias, que encerra daqui a alguns dias. */
async function sentRound({
  teacherCount = 2,
  closesInDays = 3,
  autoReminders = true,
  schoolName = "Escola A",
} = {}) {
  const { user, school } = await createManager({ schoolName });
  const teachers = await createTeachers(school.id, teacherCount);
  const roundId = await saveDraftRound(school.id, user.id, {
    title: null,
    closesAt: parseDeadline(toDateInputValue(inDays(closesInDays))) as Date,
    inviteMessage: "Contamos com você!",
    autoReminders,
    teacherIds: teachers.map((teacher) => teacher.id),
  });
  await openRound(school.id, user.id, roundId);
  let progress = await processRoundEmails(school.id, roundId);
  while (progress.remaining > 0) progress = await processRoundEmails(school.id, roundId);
  await testDb.round.update({ where: { id: roundId }, data: { openedAt: inDays(-10) } });
  await testDb.invitation.updateMany({ where: { roundId }, data: { lastSentAt: inDays(-10) } });
  clearEmails();
  return { user, school, teachers, roundId };
}

async function answer(roundId: string, teacherId: string | undefined) {
  const { id } = await testDb.invitation.findFirstOrThrow({ where: { roundId, teacherId } });
  await testDb.submission.create({
    data: { invitationId: id, status: "SUBMITTED", submittedAt: new Date() },
  });
}

function recipients() {
  return readEmails()
    .map((email) => email.to)
    .sort();
}

beforeEach(async () => {
  await resetDatabase();
  clearEmails();
});

describe("lembretes automáticos", () => {
  it("vão só para quem não respondeu, com a mensagem da escola e o contato da rodada", async () => {
    const { user, school, teachers, roundId } = await sentRound({ teacherCount: 3 });
    await answer(roundId, teachers[0]?.id);

    expect(await runAutoReminders()).toEqual({ queued: 2, processed: 2, waiting: 0 });

    expect(recipients()).toEqual([teachers[1]?.email, teachers[2]?.email].sort());
    expect(readEmails()[0]).toMatchObject({
      subject: "Lembrete: questionário TPACK de Escola A",
      replyTo: user.email,
    });
    expect(readEmails()[0]?.text).toContain("Contamos com você!");
    const log = await testDb.auditLog.findFirstOrThrow({
      where: { action: "ROUND_REMINDER_SENT" },
    });
    expect(log).toMatchObject({ actorUserId: null, schoolId: school.id });
    expect(log.metadata).toMatchObject({ roundId, invitations: 2, automatic: true });
  });

  it("não repete no mesmo dia, nem com duas execuções ao mesmo tempo", async () => {
    await sentRound({ teacherCount: 2 });

    await Promise.all([runAutoReminders(), runAutoReminders()]);
    await runAutoReminders();

    expect(readEmails()).toHaveLength(2);
    expect(await testDb.auditLog.count({ where: { action: "ROUND_REMINDER_SENT" } })).toBe(1);
  });

  it("não repete se outra execução já lembrou depois de a tarefa listar as rodadas", async () => {
    const { school, roundId } = await sentRound({ teacherCount: 1 });
    await runAutoReminders();

    expect(await remindAutomatically(school.id, roundId, new Date())).toBe(0);
    expect(await testDb.emailOutbox.count({ where: { type: "ROUND_REMINDER" } })).toBe(1);
  });

  it("lembra de novo na véspera", async () => {
    const { roundId } = await sentRound({ teacherCount: 1, closesInDays: 1 });
    await testDb.round.update({ where: { id: roundId }, data: { lastReminderAt: inDays(-2) } });

    expect((await runAutoReminders()).processed).toBe(1);
  });

  it("respeita rodada longe do prazo, encerrada, sem a opção ou de escola suspensa", async () => {
    await sentRound({ closesInDays: 5 });
    await sentRound({ autoReminders: false });
    const closed = await sentRound();
    await testDb.round.update({ where: { id: closed.roundId }, data: { status: "CLOSED" } });
    const suspended = await sentRound();
    await testDb.school.update({
      where: { id: suspended.school.id },
      data: { status: "SUSPENDED" },
    });

    expect(await runAutoReminders()).toEqual({ queued: 0, processed: 0, waiting: 0 });
    expect(readEmails()).toHaveLength(0);
  });

  it("não lembra quem recebeu o convite hoje, não o recebeu, foi cancelado ou arquivado", async () => {
    const { teachers, roundId } = await sentRound({ teacherCount: 5 });
    const [today, failed, cancelled, archived, kept] = teachers;
    const change = (teacherId: string | undefined, data: object) =>
      testDb.invitation.updateMany({ where: { roundId, teacherId }, data });
    await change(today?.id, { lastSentAt: new Date() });
    await change(failed?.id, { deliveryStatus: "FAILED" });
    await change(cancelled?.id, { cancelledAt: new Date() });
    await testDb.teacher.update({
      where: { id: archived?.id },
      data: { archivedAt: new Date() },
    });

    await runAutoReminders();

    expect(recipients()).toEqual([kept?.email]);
  });

  it("com todos respondidos, a rodada não conta como lembrada", async () => {
    const { school, teachers, roundId } = await sentRound({ teacherCount: 1 });
    await answer(roundId, teachers[0]?.id);

    expect((await runAutoReminders()).queued).toBe(0);
    expect((await getRoundDetail(school.id, roundId))?.lastReminderAt).toBeNull();
  });

  it("atende várias escolas na mesma execução, cada uma com o próprio nome", async () => {
    await sentRound({ teacherCount: 1, schoolName: "Escola A" });
    await sentRound({ teacherCount: 1, schoolName: "Escola B" });

    await runAutoReminders();

    expect(
      readEmails()
        .map((email) => email.subject)
        .sort(),
    ).toEqual([
      "Lembrete: questionário TPACK de Escola A",
      "Lembrete: questionário TPACK de Escola B",
    ]);
  });

  it("o que não couber na cota sai no dia seguinte, menos para quem já respondeu", async () => {
    const { teachers, roundId } = await sentRound({ teacherCount: 3 });
    const quota = vi.spyOn(emailService, "getRemainingDailyEmails").mockResolvedValue(1);

    expect(await runAutoReminders()).toEqual({ queued: 3, processed: 1, waiting: 2 });
    const [first] = recipients();
    const [answered, waiting] = teachers.filter((teacher) => teacher.email !== first);
    await answer(roundId, answered?.id);
    quota.mockRestore();

    expect(await runAutoReminders()).toEqual({ queued: 0, processed: 2, waiting: 0 });
    expect(recipients()).toEqual([first, waiting?.email].sort());
  });
});
