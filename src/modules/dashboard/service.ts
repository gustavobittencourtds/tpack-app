import { db } from "@/lib/db";
import { deliverableRoundEmailsWhere } from "@/modules/email/service";
import { toDateInputValue } from "@/modules/rounds/schemas";
import { listRounds } from "@/modules/rounds/service";
import { roundLabel } from "@/modules/rounds/status";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Prazo próximo o bastante para pedir atenção do gestor. */
const DEADLINE_WARNING_DAYS = 3;

function pendingText(count: number) {
  return count === 1 ? "falta 1 professor responder" : `faltam ${count} professores responder`;
}

/** Dias de calendário em Brasília, porque o prazo vai até o fim do dia: 0 é hoje, 1 é amanhã. */
export function daysUntil(date: Date, now = new Date()) {
  const [end, today] = [date, now].map((value) => Date.parse(toDateInputValue(value)));
  return Math.max(0, Math.round((Number(end) - Number(today)) / DAY_MS));
}

export async function getDashboard(schoolId: string) {
  const [rounds, teacherCount, failures, pendingEmails] = await Promise.all([
    listRounds(schoolId),
    db.teacher.count({ where: { schoolId, archivedAt: null } }),
    db.invitation.groupBy({
      by: ["roundId"],
      where: { schoolId, cancelledAt: null, deliveryStatus: "FAILED" },
      _count: true,
    }),
    db.emailOutbox.count({ where: deliverableRoundEmailsWhere(schoolId) }),
  ]);

  const failuresByRound = new Map(failures.map((item) => [item.roundId, item._count]));
  const open = rounds.filter((round) => round.effectiveStatus === "OPEN");
  const invited = open.reduce((sum, round) => sum + round.invited, 0);
  const answered = open.reduce((sum, round) => sum + round.answered, 0);

  const openRounds = open
    .map((round) => ({
      id: round.id,
      label: roundLabel(round),
      invited: round.invited,
      answered: round.answered,
      responseRate: round.responseRate,
      daysLeft: daysUntil(round.closesAt),
      failed: failuresByRound.get(round.id) ?? 0,
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);

  const attention = openRounds.flatMap((round) => [
    ...(round.failed > 0
      ? [
          {
            roundId: round.id,
            kind: "failed" as const,
            text: `${round.label}: ${round.failed === 1 ? "1 e-mail não entregue" : `${round.failed} e-mails não entregues`}`,
          },
        ]
      : []),
    ...(round.daysLeft <= DEADLINE_WARNING_DAYS && round.answered < round.invited
      ? [
          {
            roundId: round.id,
            kind: "deadline" as const,
            text: `${round.label}: encerra ${round.daysLeft === 0 ? "hoje" : round.daysLeft === 1 ? "amanhã" : `em ${round.daysLeft} dias`}, ${pendingText(round.invited - round.answered)}`,
          },
        ]
      : []),
  ]);

  const recentClosed = rounds
    .filter((round) => round.effectiveStatus === "CLOSED")
    .slice(0, 3)
    .map((round) => ({
      id: round.id,
      label: roundLabel(round),
      invited: round.invited,
      answered: round.answered,
      responseRate: round.responseRate,
    }));

  return {
    teacherCount,
    hasRounds: rounds.length > 0,
    draftCount: rounds.filter((round) => round.effectiveStatus === "DRAFT").length,
    openCount: open.length,
    responseRate: invited ? Math.round((answered / invited) * 100) : null,
    pendingResponses: invited - answered,
    // Só das rodadas abertas, onde ainda dá para reenviar. São as mesmas listadas em attention.
    failedEmails: openRounds.reduce((sum, round) => sum + round.failed, 0),
    pendingEmails,
    openRounds,
    attention,
    recentClosed,
  };
}
