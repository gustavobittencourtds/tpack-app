export type EffectiveRoundStatus = "DRAFT" | "OPEN" | "CLOSED";

/** Encerrar não depende da tarefa diária: passado o prazo, a rodada aberta já conta como encerrada. */
export function effectiveRoundStatus(
  round: { status: EffectiveRoundStatus; closesAt: Date },
  now = new Date(),
): EffectiveRoundStatus {
  return round.status === "OPEN" && round.closesAt <= now ? "CLOSED" : round.status;
}

/** A mesma regra de effectiveRoundStatus, para consultas: aberta e dentro do prazo. */
export function openRoundWhere(now = new Date()) {
  return { status: "OPEN" as const, closesAt: { gt: now } };
}

export type ResponseStatus = "CANCELLED" | "NOT_STARTED" | "IN_PROGRESS" | "SUBMITTED" | "REOPENED";

export function responseStatus(invitation: {
  cancelledAt: Date | null;
  reopenedAt: Date | null;
  submissions: { status: "DRAFT" | "SUBMITTED" | "SUPERSEDED" }[];
}): ResponseStatus {
  if (invitation.cancelledAt) return "CANCELLED";
  const statuses = invitation.submissions.map((submission) => submission.status);
  if (statuses.includes("SUBMITTED")) return invitation.reopenedAt ? "REOPENED" : "SUBMITTED";
  return statuses.includes("DRAFT") ? "IN_PROGRESS" : "NOT_STARTED";
}

export function roundLabel(round: { number: number | null; title: string | null }) {
  const base = round.number ? `Rodada ${round.number}` : "Rascunho";
  return round.title ? `${base} · ${round.title}` : base;
}
