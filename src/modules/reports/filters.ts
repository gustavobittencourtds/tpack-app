import {
  TEACHER_AREAS,
  TEACHING_STAGES,
  type TeacherAreaKey,
  type TeachingStageKey,
} from "@/modules/teachers/options";
import type { ReportFilters } from "./service";

/** Lê os filtros da URL, aceitando só valores das listas fixas. */
export function parseReportFilters(params: Record<string, string | string[] | undefined>) {
  const area = typeof params.area === "string" ? params.area : "";
  const stage = typeof params.etapa === "string" ? params.etapa : "";
  const filters: ReportFilters = {
    area: area in TEACHER_AREAS ? (area as TeacherAreaKey) : null,
    stage: stage in TEACHING_STAGES ? (stage as TeachingStageKey) : null,
  };
  return filters;
}

export function filtersQuery(filters: ReportFilters) {
  const query = new URLSearchParams();
  if (filters.area) query.set("area", filters.area);
  if (filters.stage) query.set("etapa", filters.stage);
  const text = query.toString();
  return text ? `?${text}` : "";
}

export function filtersLabel(filters: ReportFilters) {
  const parts = [
    filters.area ? `Área: ${TEACHER_AREAS[filters.area]}` : null,
    filters.stage ? `Etapa: ${TEACHING_STAGES[filters.stage]}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}
