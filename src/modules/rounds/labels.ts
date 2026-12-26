import type { EffectiveRoundStatus, ResponseStatus } from "./status";

export const ROUND_STATUS_LABELS: Record<EffectiveRoundStatus, string> = {
  DRAFT: "Rascunho",
  OPEN: "Aberta",
  CLOSED: "Encerrada",
};

export const RESPONSE_LABELS: Record<ResponseStatus, string> = {
  CANCELLED: "Convite cancelado",
  NOT_STARTED: "Não iniciou",
  IN_PROGRESS: "Em andamento",
  SUBMITTED: "Respondeu",
  REOPENED: "Nova resposta pedida",
};

export const AUTO_REMINDER_HINT =
  "Um e-mail 3 dias antes do encerramento e outro na véspera, pela manhã, só para quem ainda não respondeu.";
