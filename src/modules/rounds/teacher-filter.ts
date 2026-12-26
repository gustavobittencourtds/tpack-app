import type { TeacherAreaKey, TeachingStageKey } from "@/modules/teachers/options";

export interface FilterableTeacher {
  name: string;
  email: string;
  area: TeacherAreaKey | null;
  stage: TeachingStageKey | null;
}

/** Vazio não filtra. Em área e etapa, NOT_INFORMED acha quem está com o campo em branco. */
export interface TeacherFilter {
  search: string;
  area: string;
  stage: string;
}

export const NOT_INFORMED = "NOT_INFORMED";
export const EMPTY_FILTER: TeacherFilter = { search: "", area: "", stage: "" };

function matchesGroup(value: string | null, wanted: string) {
  return !wanted || (value ?? NOT_INFORMED) === wanted;
}

export function matchesFilter(teacher: FilterableTeacher, { search, area, stage }: TeacherFilter) {
  const term = search.trim().toLowerCase();
  return (
    [teacher.name, teacher.email].some((text) => text.toLowerCase().includes(term)) &&
    matchesGroup(teacher.area, area) &&
    matchesGroup(teacher.stage, stage)
  );
}

/**
 * Só os grupos que existem na lista, na ordem do cadastro. Sem ninguém com o campo preenchido, não
 * há o que filtrar e a lista volta vazia.
 */
export function filterOptions<Key extends string>(
  teachers: FilterableTeacher[],
  field: "area" | "stage",
  labels: Record<Key, string>,
) {
  const present = new Set<string>(teachers.map((teacher) => teacher[field] ?? NOT_INFORMED));
  const options = (Object.entries(labels) as [Key, string][])
    .filter(([value]) => present.has(value))
    .map(([value, label]) => ({ value: value as string, label }));

  if (options.length > 0 && present.has(NOT_INFORMED)) {
    options.push({ value: NOT_INFORMED, label: "Não informada" });
  }
  return options;
}
