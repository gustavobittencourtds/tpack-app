import { describe, expect, it } from "vitest";
import { TEACHER_AREAS, TEACHING_STAGES } from "@/modules/teachers/options";
import {
  EMPTY_FILTER,
  filterOptions,
  matchesFilter,
  NOT_INFORMED,
  type FilterableTeacher,
  type TeacherFilter,
} from "./teacher-filter";

const teachers: FilterableTeacher[] = [
  { name: "Ana Lima", email: "ana@example.com", area: "MATHEMATICS", stage: "HIGH_SCHOOL" },
  { name: "Bruno Sá", email: "bruno@example.com", area: "LANGUAGES", stage: "HIGH_SCHOOL" },
  { name: "Carla Reis", email: "carla@example.com", area: "MATHEMATICS", stage: null },
];

function names(filter: Partial<TeacherFilter>) {
  return teachers
    .filter((teacher) => matchesFilter(teacher, { ...EMPTY_FILTER, ...filter }))
    .map((teacher) => teacher.name);
}

describe("filtro de professores da rodada", () => {
  it("sem nada escolhido, mostra todos", () => {
    expect(names({})).toHaveLength(3);
  });

  it("combina texto, área e etapa", () => {
    expect(names({ area: "MATHEMATICS" })).toEqual(["Ana Lima", "Carla Reis"]);
    expect(names({ area: "MATHEMATICS", stage: "HIGH_SCHOOL" })).toEqual(["Ana Lima"]);
    expect(names({ stage: "HIGH_SCHOOL", search: " BRUNO@ " })).toEqual(["Bruno Sá"]);
    expect(names({ area: "LANGUAGES", search: "ana" })).toEqual([]);
  });

  it("acha quem está sem a informação", () => {
    expect(names({ stage: NOT_INFORMED })).toEqual(["Carla Reis"]);
  });

  it("oferece só os grupos que existem, na ordem do cadastro", () => {
    expect(filterOptions(teachers, "area", TEACHER_AREAS)).toEqual([
      { value: "LANGUAGES", label: "Linguagens" },
      { value: "MATHEMATICS", label: "Matemática" },
    ]);
    expect(filterOptions(teachers, "stage", TEACHING_STAGES)).toEqual([
      { value: "HIGH_SCHOOL", label: "Ensino Médio" },
      { value: NOT_INFORMED, label: "Não informada" },
    ]);
  });

  it("não oferece filtro quando ninguém tem a informação", () => {
    const blank = teachers.map((teacher) => ({ ...teacher, area: null }));
    expect(filterOptions(blank, "area", TEACHER_AREAS)).toEqual([]);
  });
});
