import { formatModes, formatNumber } from "./statistics";
import type { RoundReport, TeacherHistory } from "./service";

type Cell = string | number | null | undefined;

// Uma célula que começa assim vira fórmula ao abrir a planilha. Nomes vêm de importação de CSV.
const FORMULA_START = /^[=+\-@\t\r]/;

export function csvCell(value: Cell) {
  if (value === null || value === undefined) return "";
  let text = String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[;"\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Ponto e vírgula, vírgula decimal e BOM: o formato que o Excel em português abre direto. */
export function toCsv(rows: Cell[][]) {
  return `﻿${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}\r\n`;
}

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function roundStatisticsCsv(report: RoundReport) {
  const rows: Cell[][] = [
    [
      "Dimensão",
      "Questão",
      "Respostas",
      "Média",
      "Desvio padrão",
      "Mediana",
      "Moda",
      "Amplitude",
      "CV (%)",
    ],
  ];

  for (const section of report.sections) {
    for (const { text, statistics } of section.questions) {
      rows.push(
        statistics
          ? [
              section.title,
              text,
              statistics.n,
              formatNumber(statistics.mean),
              formatNumber(statistics.standardDeviation),
              formatNumber(statistics.median),
              formatModes(statistics.modes),
              formatNumber(statistics.range),
              formatNumber(statistics.coefficientOfVariation),
            ]
          : [section.title, text, 0],
      );
    }
    if (section.kind === "CONSTRUCT" && section.construct) {
      const { construct } = section;
      rows.push([
        section.title,
        "Nota do construto (média das 4 questões por professor)",
        construct.n,
        formatNumber(construct.mean),
        formatNumber(construct.standardDeviation),
        formatNumber(construct.median),
        formatModes(construct.modes),
        formatNumber(construct.range),
        formatNumber(construct.coefficientOfVariation),
      ]);
    }
  }
  return toCsv(rows);
}

export function roundAnswersCsv(table: {
  questions: { id: string; code: string; text: string; type: "SCALE" | "TEXT" }[];
  rows: {
    teacherName: string;
    teacherEmail: string;
    area: string;
    stage: string;
    submittedAt: Date | null;
    answers: Map<string, { scale: number | null; text: string | null }>;
  }[];
}) {
  const header: Cell[] = [
    "Professor",
    "E-mail",
    "Área",
    "Etapa",
    "Enviado em",
    ...table.questions.map((question) => `${question.code} - ${question.text}`),
  ];
  const rows = table.rows.map((row): Cell[] => [
    row.teacherName,
    row.teacherEmail,
    row.area,
    row.stage,
    row.submittedAt ? dateTime.format(row.submittedAt) : "",
    ...table.questions.map((question) => {
      const answer = row.answers.get(question.id);
      if (!answer) return "";
      return answer.scale !== null ? formatNumber(answer.scale, 1) : answer.text;
    }),
  ]);
  return toCsv([header, ...rows]);
}

export function teacherAnswersCsv(history: TeacherHistory) {
  const rows: Cell[][] = [["Rodada", "Enviado em", "Situação", "Seção", "Questão", "Resposta"]];
  for (const round of history.rounds) {
    for (const view of [round.current, ...round.previous]) {
      if (!view) continue;
      for (const section of view.sections) {
        for (const answer of section.answers) {
          rows.push([
            round.label,
            view.submittedAt ? dateTime.format(view.submittedAt) : "",
            view.status === "SUBMITTED" ? "Válida" : "Substituída",
            section.title,
            answer.text,
            answer.value,
          ]);
        }
      }
    }
  }
  return toCsv(rows);
}
