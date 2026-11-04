import Papa from "papaparse";
import { TEACHER_AREAS, TEACHING_STAGES } from "./options";
import { teacherSchema, type TeacherInput } from "./schemas";

export const MAX_CSV_BYTES = 512 * 1024;
export const MAX_CSV_ROWS = 2000;

export interface ParsedRow {
  line: number;
  name: string;
  email: string;
  status: "valid" | "invalid" | "duplicateInFile";
  issues: string[];
  data?: TeacherInput;
}

export type ParsedCsv = { ok: true; rows: ParsedRow[] } | { ok: false; error: string };

type Column = "name" | "email" | "area" | "stage";

const HEADER_ALIASES: Record<string, Column> = {
  nome: "name",
  name: "name",
  professor: "name",
  professora: "name",
  email: "email",
  mail: "email",
  area: "area",
  areadoconhecimento: "area",
  etapa: "stage",
  etapadeensino: "stage",
};

/** Ignora acentos, maiúsculas e pontuação, como nas variações comuns de planilhas. */
function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function buildLookup<Key extends string>(labels: Record<Key, string>) {
  return new Map(
    (Object.entries(labels) as [Key, string][]).map(([key, label]) => [normalize(label), key]),
  );
}

const AREA_LOOKUP = buildLookup(TEACHER_AREAS);
const STAGE_LOOKUP = buildLookup(TEACHING_STAGES);

/** Excel no Brasil costuma salvar em Windows-1252, não em UTF-8. */
export function decodeCsv(bytes: Uint8Array) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/**
 * Excel em português separa as colunas com ponto e vírgula. O separador vem do cabeçalho, que
 * nunca tem vírgulas nos nomes: o palpite automático do Papa Parse errava em arquivos de duas
 * colunas separados por ponto e vírgula.
 */
function detectDelimiter(text: string) {
  const header = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (delimiter: string) => header.split(delimiter).length - 1;
  return [";", "\t", ","].reduce((best, delimiter) =>
    count(delimiter) > count(best) ? delimiter : best,
  );
}

export function parseTeacherCsv(text: string): ParsedCsv {
  const clean = text.replace(/^﻿/, "");
  const { data } = Papa.parse<string[]>(clean, {
    delimiter: detectDelimiter(clean),
  });

  const [headerRow, ...lines] = data;
  const columns = new Map<Column, number>();
  headerRow?.forEach((header, index) => {
    const column = HEADER_ALIASES[normalize(header)];
    if (column && !columns.has(column)) columns.set(column, index);
  });

  if (!columns.has("name") || !columns.has("email")) {
    return { ok: false, error: 'A primeira linha precisa ter as colunas "nome" e "email".' };
  }

  const cell = (row: string[], column: Column) => {
    const index = columns.get(column);
    return index === undefined ? "" : (row[index] ?? "").trim();
  };

  const isBlank = (row: string[]) => row.every((value) => value.trim() === "");
  if (lines.filter((row) => !isBlank(row)).length > MAX_CSV_ROWS) {
    return { ok: false, error: `Envie no máximo ${MAX_CSV_ROWS} professores por arquivo.` };
  }

  const seenEmails = new Set<string>();
  const rows: ParsedRow[] = [];

  lines.forEach((row, index) => {
    if (isBlank(row)) return;

    const line = index + 2;
    const name = cell(row, "name");
    const email = cell(row, "email");
    const areaLabel = cell(row, "area");
    const stageLabel = cell(row, "stage");
    const area = areaLabel ? AREA_LOOKUP.get(normalize(areaLabel)) : null;
    const stage = stageLabel ? STAGE_LOOKUP.get(normalize(stageLabel)) : null;

    const parsed = teacherSchema.safeParse({
      name,
      email,
      area: area ?? null,
      stage: stage ?? null,
    });
    const issues = parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
    if (area === undefined) issues.push(`Área desconhecida: ${areaLabel}.`);
    if (stage === undefined) issues.push(`Etapa desconhecida: ${stageLabel}.`);

    if (!parsed.success || issues.length > 0) {
      rows.push({ line, name, email, status: "invalid", issues });
      return;
    }

    if (seenEmails.has(parsed.data.email)) {
      rows.push({
        line,
        name,
        email,
        status: "duplicateInFile",
        issues: ["E-mail repetido no arquivo."],
      });
      return;
    }

    seenEmails.add(parsed.data.email);
    rows.push({ line, name, email, status: "valid", issues: [], data: parsed.data });
  });

  if (rows.length === 0) return { ok: false, error: "O arquivo não tem professores." };

  return { ok: true, rows };
}
