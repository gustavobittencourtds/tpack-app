import { toDateInputValue } from "./schemas";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Quantos dias antes do encerramento sai cada lembrete automático. */
export const AUTO_REMINDER_DAYS = [3, 1];

/** 9h em Brasília. Precisa ser a mesma hora do agendamento em vercel.json. */
export const AUTO_REMINDER_HOUR_UTC = 12;

interface ReminderSchedule {
  closesAt: Date;
  openedAt: Date | null;
  lastReminderAt: Date | null;
}

/** Número do dia no calendário de Brasília, para comparar datas sem depender da hora. */
function dayNumber(date: Date) {
  return Date.parse(toDateInputValue(date)) / DAY_MS;
}

/**
 * Vale o marco mais recente já alcançado, e não só o dia exato, porque a Vercel pode pular uma
 * execução. Abrir a rodada ou lembrar à mão depois do marco já conta, para ninguém receber dois
 * avisos seguidos.
 */
export function isAutoReminderDue(round: ReminderSchedule, now: Date) {
  if (now >= round.closesAt) return false;

  const today = dayNumber(now);
  const closing = dayNumber(round.closesAt);
  const reached = AUTO_REMINDER_DAYS.map((days) => closing - days).filter((day) => day <= today);
  if (reached.length === 0) return false;

  const contacts = [round.openedAt, round.lastReminderAt].filter((date) => date !== null);
  return contacts.every((date) => dayNumber(date) < Math.max(...reached));
}

/** A próxima execução que vai lembrar alguém, ou null se não houver mais nenhuma até o prazo. */
export function nextAutoReminder(round: ReminderSchedule, now = new Date()) {
  const run = new Date(now);
  run.setUTCHours(AUTO_REMINDER_HOUR_UTC, 0, 0, 0);
  if (run <= now) run.setUTCDate(run.getUTCDate() + 1);

  for (; run < round.closesAt; run.setUTCDate(run.getUTCDate() + 1)) {
    if (isAutoReminderDue(round, run)) return new Date(run);
  }
  return null;
}
