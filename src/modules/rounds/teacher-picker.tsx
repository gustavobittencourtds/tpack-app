"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  TEACHER_AREAS,
  TEACHING_STAGES,
  type TeacherAreaKey,
  type TeachingStageKey,
} from "@/modules/teachers/options";
import { EMPTY_FILTER, filterOptions, matchesFilter, type TeacherFilter } from "./teacher-filter";

export interface SelectableTeacher {
  id: string;
  name: string;
  email: string;
  area: TeacherAreaKey | null;
  stage: TeachingStageKey | null;
}

interface TeacherPickerProps {
  teachers: SelectableTeacher[];
  selected: ReadonlySet<string>;
  onChange: (selected: Set<string>) => void;
  error?: string;
}

function selectedLabel(count: number, hiddenCount: number) {
  if (count === 0) return "Nenhum professor selecionado";
  const base = count === 1 ? "1 professor selecionado" : `${count} professores selecionados`;
  return hiddenCount === 0 ? base : `${base}, ${hiddenCount} fora deste filtro`;
}

/** Lista de professores com filtros. Os filtros só escondem: quem já foi marcado continua marcado. */
export function TeacherPicker({ teachers, selected, onChange, error }: TeacherPickerProps) {
  const [filter, setFilter] = useState<TeacherFilter>(EMPTY_FILTER);
  const searchRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLSelectElement>(null);
  const stageRef = useRef<HTMLSelectElement>(null);

  // O que foi escolhido antes de a página ficar interativa não dispara onChange. Sem isto, o filtro
  // pareceria aplicado no campo, e "Selecionar todos" pegaria todos os professores.
  useEffect(() => {
    const typed = {
      search: searchRef.current?.value ?? "",
      area: areaRef.current?.value ?? "",
      stage: stageRef.current?.value ?? "",
    };
    if (typed.search || typed.area || typed.stage) setFilter(typed);
  }, []);

  const visibleIds = useMemo(
    () =>
      new Set(
        teachers.filter((teacher) => matchesFilter(teacher, filter)).map((teacher) => teacher.id),
      ),
    [filter, teachers],
  );
  const areas = useMemo(() => filterOptions(teachers, "area", TEACHER_AREAS), [teachers]);
  const stages = useMemo(() => filterOptions(teachers, "stage", TEACHING_STAGES), [teachers]);

  const isFiltered = visibleIds.size < teachers.length;
  const hiddenSelected = [...selected].filter((id) => !visibleIds.has(id)).length;

  function toggle(id: string) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  }

  function setVisible(isSelected: boolean) {
    const next = new Set(selected);
    for (const id of visibleIds) {
      if (isSelected) next.add(id);
      else next.delete(id);
    }
    onChange(next);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-[2_1_240px]">
          <Label htmlFor="busca">Filtrar por nome ou e-mail</Label>
          <Input
            id="busca"
            type="search"
            className="mt-1.5"
            ref={searchRef}
            value={filter.search}
            onChange={(event) => setFilter({ ...filter, search: event.target.value })}
          />
        </div>
        {areas.length > 0 && (
          <div className="min-w-0 flex-[1_1_200px]">
            <Label htmlFor="filtro-area">Área</Label>
            <Select
              id="filtro-area"
              className="mt-1.5"
              ref={areaRef}
              value={filter.area}
              onChange={(event) => setFilter({ ...filter, area: event.target.value })}
            >
              <option value="">Todas</option>
              {areas.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        )}
        {stages.length > 0 && (
          <div className="min-w-0 flex-[1_1_200px]">
            <Label htmlFor="filtro-etapa">Etapa</Label>
            <Select
              id="filtro-etapa"
              className="mt-1.5"
              ref={stageRef}
              value={filter.stage}
              onChange={(event) => setFilter({ ...filter, stage: event.target.value })}
            >
              <option value="">Todas</option>
              {stages.map(({ value, label }) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <p className="font-semibold" role="status">
          {selectedLabel(selected.size, hiddenSelected)}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={visibleIds.size === 0}
            onClick={() => setVisible(true)}
          >
            {isFiltered ? `Selecionar os filtrados (${visibleIds.size})` : "Selecionar todos"}
          </Button>
          <Button
            variant="ghost"
            disabled={visibleIds.size === 0}
            onClick={() => setVisible(false)}
          >
            {isFiltered ? "Desmarcar os filtrados" : "Limpar"}
          </Button>
        </div>
      </div>
      {error && <p className="text-danger text-sm">{error}</p>}

      {visibleIds.size === 0 && (
        <p className="text-muted">Nenhum professor encontrado com esses filtros.</p>
      )}
      <ul
        hidden={visibleIds.size === 0}
        className="border-line max-h-120 overflow-y-auto rounded-xl border"
      >
        {teachers.map((teacher) => {
          const groups = [
            teacher.area && TEACHER_AREAS[teacher.area],
            teacher.stage && TEACHING_STAGES[teacher.stage],
          ].filter(Boolean);
          return (
            <li key={teacher.id} hidden={!visibleIds.has(teacher.id)}>
              <label className="border-line hover:bg-page flex min-h-11 cursor-pointer items-center gap-3 border-b px-4 py-2.5">
                <input
                  type="checkbox"
                  name="teacherIds"
                  value={teacher.id}
                  checked={selected.has(teacher.id)}
                  onChange={() => toggle(teacher.id)}
                  className="accent-primary size-5 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block font-medium wrap-break-word">{teacher.name}</span>
                  <span className="text-muted block text-sm wrap-break-word">{teacher.email}</span>
                  {groups.length > 0 && (
                    <span className="text-muted block text-sm">{groups.join(" · ")}</span>
                  )}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
