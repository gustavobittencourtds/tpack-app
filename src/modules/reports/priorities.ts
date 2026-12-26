import { MEAN_THRESHOLD, STANDARD_DEVIATION_THRESHOLD } from "./interpretation";
import type { SectionResult } from "./service";
import { formatNumber, type Statistics } from "./statistics";

export interface Priority {
  questionId: string;
  text: string;
  section: { key: string; title: string };
  reasons: string[];
}

export const PRIORITY_LIMIT = 3;

const isLow = ({ mean }: Statistics) => mean < MEAN_THRESHOLD;
const isDivided = ({ standardDeviation }: Statistics) =>
  standardDeviation > STANDARD_DEVIATION_THRESHOLD;

/**
 * Questões que mais pedem atenção, só com os limites aprovados: primeiro as médias abaixo de 3,5, da
 * menor para a maior, e depois as que mais dividem o grupo. `total` conta todas, para a tela não dar
 * a entender que só existem as três primeiras.
 */
export function findPriorities(sections: SectionResult[], limit = PRIORITY_LIMIT) {
  const candidates = sections
    .filter((section) => section.kind === "CONSTRUCT")
    .flatMap((section) =>
      section.questions.flatMap((question) =>
        question.statistics && (isLow(question.statistics) || isDivided(question.statistics))
          ? [{ section, question, statistics: question.statistics }]
          : [],
      ),
    )
    .sort((a, b) => {
      if (isLow(a.statistics) !== isLow(b.statistics)) return isLow(a.statistics) ? -1 : 1;
      const byDeviation = b.statistics.standardDeviation - a.statistics.standardDeviation;
      return isLow(a.statistics)
        ? a.statistics.mean - b.statistics.mean || byDeviation
        : byDeviation;
    });

  const items: Priority[] = candidates.slice(0, limit).map(({ section, question, statistics }) => ({
    questionId: question.id,
    text: question.text,
    section: { key: section.key, title: section.title },
    reasons: [
      ...(isLow(statistics)
        ? [
            `Média de ${formatNumber(statistics.mean)}, abaixo de ${formatNumber(MEAN_THRESHOLD, 1)}.`,
          ]
        : []),
      ...(isDivided(statistics)
        ? [
            `Respostas muito diferentes entre si (desvio padrão de ${formatNumber(statistics.standardDeviation)}).`,
          ]
        : []),
    ],
  }));

  return { items, total: candidates.length };
}

export type Priorities = ReturnType<typeof findPriorities>;

export const PRIORITIES_RULE = `Primeiro, as questões com média abaixo de ${formatNumber(MEAN_THRESHOLD, 1)}, da menor para a maior. Depois, as que mais dividem o grupo, com desvio padrão acima de ${formatNumber(STANDARD_DEVIATION_THRESHOLD, 0)}.`;

export const NO_PRIORITIES = `Nenhuma questão pede atenção: todas têm média a partir de ${formatNumber(MEAN_THRESHOLD, 1)} e desvio padrão de até ${formatNumber(STANDARD_DEVIATION_THRESHOLD, 0)}.`;
