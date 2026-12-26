import { createHash } from "node:crypto";
import { csvCell } from "./csv";
import type { RoundAnswersTable } from "./service";
import { average } from "./statistics";

type Cell = string | number | null;

/** Vírgula, ponto decimal e sem BOM: o formato que JASP, SPSS e R leem sem ajuste. */
function toPlainCsv(rows: Cell[][]) {
  return `${rows
    .map((row) =>
      row
        .map((cell) => {
          const text = csvCell(cell);
          return text.includes(",") && !text.startsWith('"') ? `"${text}"` : text;
        })
        .join(","),
    )
    .join("\r\n")}\r\n`;
}

/** Sem acentos, porque o SPSS pode abrir o arquivo em outra codificação. */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "");

/** Até quatro casas: 3,475 continua exato, e uma dízima não ocupa a coluna inteira. */
const plainNumber = (value: number) => String(Number(value.toFixed(4)));

const scaleQuestions = ({ questions }: Pick<RoundAnswersTable, "questions">) =>
  questions.filter((question) => question.type === "SCALE");

function constructsOf(table: Pick<RoundAnswersTable, "questions">) {
  const constructs = new Map(
    table.questions
      .filter(({ section }) => section.kind === "CONSTRUCT")
      .map(({ section }) => [section.key, section.title] as const),
  );
  return [...constructs].map(([key, title]) => ({ key, title, code: `${key}_nota` }));
}

/**
 * Uma linha por professor, sem nada que o identifique diretamente. O comentário fica de fora porque
 * é texto livre. A ordem das linhas e o código não seguem a ordem alfabética nem a de envio.
 */
export function researchCsv(table: RoundAnswersTable) {
  const questions = scaleQuestions(table);
  const constructs = constructsOf(table);
  const digits = Math.max(2, String(table.rows.length).length);

  const rows = table.rows
    .map((row) => ({
      ...row,
      order: createHash("sha256").update(`${table.roundId}:${row.invitationId}`).digest("hex"),
    }))
    .sort((a, b) => (a.order < b.order ? -1 : 1))
    .map(({ area, stage, answers }, index): Cell[] => {
      const scale = (id: string) => answers.get(id)?.scale ?? null;
      return [
        `P${String(index + 1).padStart(digits, "0")}`,
        table.number,
        plain(area),
        plain(stage),
        ...questions.map(({ id }) => {
          const value = scale(id);
          return value === null ? null : plainNumber(value);
        }),
        ...constructs.map(({ key }) => {
          const score = average(
            questions
              .filter(({ section }) => section.key === key)
              .flatMap(({ id }) => {
                const value = scale(id);
                return value === null ? [] : [value];
              }),
          );
          return score === null ? null : plainNumber(score);
        }),
      ];
    });

  return toPlainCsv([
    [
      "participante",
      "rodada",
      "area",
      "etapa",
      ...questions.map(({ code }) => code),
      ...constructs.map(({ code }) => code),
    ],
    ...rows,
  ]);
}

/** O que cada coluna do arquivo para pesquisa significa. */
export function researchDictionary(table: Pick<RoundAnswersTable, "questions">): Cell[][] {
  return [
    ["Coluna", "Dimensão", "Significado"],
    ["participante", "", "Código sem relação com o nome. Muda de uma rodada para outra"],
    ["rodada", "", "Número da rodada"],
    ["area", "", "Área do conhecimento no envio do convite. Vazia se não foi informada"],
    ["etapa", "", "Etapa de ensino no envio do convite. Vazia se não foi informada"],
    ...scaleQuestions(table).map(({ code, section, text }) => [
      code,
      section.title,
      `${text} (de 1 a 5, com passo de 0,1)`,
    ]),
    ...constructsOf(table).map(({ code, title }) => [
      code,
      title,
      "Nota do construto: média das questões dele para o participante",
    ]),
  ];
}
