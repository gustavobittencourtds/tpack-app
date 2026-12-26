import type { Route } from "next";
import { filtersQuery } from "@/modules/reports/filters";
import type { ReportFilters } from "@/modules/reports/service";

export const ROUND_TABS = ["resumo", "questoes", "professores"] as const;

export type RoundTab = (typeof ROUND_TABS)[number];

/** Sem aba na URL, abre o resumo. Antes da primeira resposta, o que interessa são os convites. */
export function parseRoundTab(value: unknown, answered: number): RoundTab {
  const tab = ROUND_TABS.find((item) => item === value);
  return tab ?? (answered > 0 ? "resumo" : "professores");
}

/** Os filtros acompanham a troca de aba. */
export function roundTabHref(roundId: string, tab: RoundTab, filters: ReportFilters = {}) {
  const query = new URLSearchParams(filtersQuery(filters));
  query.set("aba", tab);
  return `/rodadas/${roundId}?${query}` as Route;
}

/** Abre a aba das questões já com o detalhamento de uma delas. */
export function questionHref(roundId: string, questionId: string, filters: ReportFilters = {}) {
  return `${roundTabHref(roundId, "questoes", filters)}&questao=${questionId}#questao-${questionId}` as Route;
}
