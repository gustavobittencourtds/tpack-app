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
