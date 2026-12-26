import { db } from "@/lib/db";
import { errorSummary } from "@/lib/errors";
import { deliverableWhere, deliverEmail, getRemainingDailyEmails } from "@/modules/email/service";
import { AUTO_REMINDER_DAYS, isAutoReminderDue } from "./auto-reminders";
import { remindAutomatically } from "./service";
import { openRoundWhere } from "./status";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Folga de um dia, porque o prazo vai até o fim do dia escolhido. */
const WINDOW_MS = (Math.max(...AUTO_REMINDER_DAYS) + 1) * DAY_MS;
/** A função da Vercel pode rodar por até 5 minutos. A margem cobre o último envio. */
const TIME_BUDGET_MS = 4 * 60 * 1000;

function autoReminderRoundWhere(now?: Date) {
  return {
    ...openRoundWhere(now),
    autoReminders: true,
    school: { status: "APPROVED" as const },
  };
}

/**
 * Tarefa diária, para todas as escolas. É o único serviço de rodadas sem schoolId, porque só a
 * Vercel a dispara. Rodar duas vezes no mesmo dia não repete lembretes.
 */
export async function runAutoReminders(now = new Date()) {
  const startedAt = Date.now();

  const rounds = await db.round.findMany({
    where: {
      ...autoReminderRoundWhere(now),
      closesAt: { gt: now, lt: new Date(now.getTime() + WINDOW_MS) },
    },
    select: { id: true, schoolId: true, closesAt: true, openedAt: true, lastReminderAt: true },
  });

  let queued = 0;
  for (const round of rounds.filter((item) => isAutoReminderDue(item, now))) {
    try {
      queued += await remindAutomatically(round.schoolId, round.id, now);
    } catch (error) {
      // Uma rodada com problema não impede os lembretes das outras escolas.
      console.error("Falha ao preparar um lembrete automático", errorSummary(error));
    }
  }

  return { queued, ...(await deliverAutoReminders(startedAt + TIME_BUDGET_MS)) };
}

/** Inclui os que não couberam na execução anterior. O que sobrar aparece no painel do gestor. */
async function deliverAutoReminders(deadline: number) {
  const where = {
    ...deliverableWhere(),
    type: "ROUND_REMINDER" as const,
    invitation: { round: autoReminderRoundWhere() },
  };
  const batch = await db.emailOutbox.findMany({
    where,
    orderBy: { createdAt: "asc" },
    take: await getRemainingDailyEmails(),
    select: { id: true },
  });

  let processed = 0;
  // Um de cada vez, porque o Gmail limita conexões simultâneas.
  for (const { id } of batch) {
    if (Date.now() >= deadline) break;
    await deliverEmail(id);
    processed += 1;
  }
  return { processed, waiting: await db.emailOutbox.count({ where }) };
}
