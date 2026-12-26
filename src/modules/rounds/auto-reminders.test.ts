import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AUTO_REMINDER_HOUR_UTC, isAutoReminderDue, nextAutoReminder } from "./auto-reminders";
import { parseDeadline } from "./schemas";

/** 9h em Brasília do dia indicado. */
const at = (day: string, time = "09:00:00") => new Date(`${day}T${time}-03:00`);

const round = {
  closesAt: parseDeadline("2027-03-20") as Date,
  openedAt: at("2027-03-01"),
  lastReminderAt: null as Date | null,
};

describe("lembrete automático", () => {
  it("sai 3 dias antes e na véspera", () => {
    expect(isAutoReminderDue(round, at("2027-03-16"))).toBe(false);
    expect(isAutoReminderDue(round, at("2027-03-17"))).toBe(true);
    const reminded = { ...round, lastReminderAt: at("2027-03-17") };
    expect(isAutoReminderDue(reminded, at("2027-03-17", "10:00:00"))).toBe(false);
    expect(isAutoReminderDue(reminded, at("2027-03-18"))).toBe(false);
    expect(isAutoReminderDue(reminded, at("2027-03-19"))).toBe(true);
  });

  it("recupera o dia que a tarefa pulou, uma vez só", () => {
    expect(isAutoReminderDue(round, at("2027-03-18"))).toBe(true);
    // No último dia, um lembrete cobre os dois que faltaram.
    expect(isAutoReminderDue(round, at("2027-03-20"))).toBe(true);
    const reminded = { ...round, lastReminderAt: at("2027-03-20") };
    expect(isAutoReminderDue(reminded, at("2027-03-20", "20:00:00"))).toBe(false);
  });

  it("um lembrete manual no mesmo período já conta", () => {
    const reminded = { ...round, lastReminderAt: at("2027-03-17", "00:30:00") };
    expect(isAutoReminderDue(reminded, at("2027-03-17"))).toBe(false);
    // O da véspera do marco não conta: ainda faltavam 4 dias.
    const earlier = { ...round, lastReminderAt: at("2027-03-16", "23:30:00") };
    expect(isAutoReminderDue(earlier, at("2027-03-17"))).toBe(true);
  });

  it("não lembra logo depois do convite de uma rodada curta", () => {
    const short = { ...round, openedAt: at("2027-03-18", "15:00:00") };
    expect(isAutoReminderDue(short, at("2027-03-18"))).toBe(false);
    expect(isAutoReminderDue(short, at("2027-03-19"))).toBe(true);
    const lastDay = { ...round, openedAt: at("2027-03-19") };
    expect(isAutoReminderDue(lastDay, at("2027-03-20"))).toBe(false);
  });

  it("para com o prazo encerrado", () => {
    expect(isAutoReminderDue(round, at("2027-03-21"))).toBe(false);
  });

  it("prorrogar muda as datas", () => {
    const extended = {
      ...round,
      lastReminderAt: at("2027-03-19"),
      closesAt: parseDeadline("2027-03-30") as Date,
    };
    expect(isAutoReminderDue(extended, at("2027-03-20"))).toBe(false);
    expect(nextAutoReminder(extended, at("2027-03-20"))).toEqual(at("2027-03-27"));
  });

  it("informa a próxima data, ou nenhuma", () => {
    expect(nextAutoReminder(round, at("2027-03-02"))).toEqual(at("2027-03-17"));
    const reminded = { ...round, lastReminderAt: at("2027-03-17") };
    expect(nextAutoReminder(reminded, at("2027-03-17", "09:05:00"))).toEqual(at("2027-03-19"));
    const done = { ...round, lastReminderAt: at("2027-03-19") };
    expect(nextAutoReminder(done, at("2027-03-19", "09:05:00"))).toBeNull();
  });

  it("usa a mesma hora do agendamento da Vercel", () => {
    const { crons } = JSON.parse(readFileSync("vercel.json", "utf8")) as { crons: unknown };
    expect(crons).toEqual([
      { path: "/api/cron/lembretes", schedule: `0 ${AUTO_REMINDER_HOUR_UTC} * * *` },
    ]);
  });
});
