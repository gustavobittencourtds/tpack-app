import { MEAN_THRESHOLD } from "./interpretation";

const FIRST = 1;
const LAST = 5;
const STEP = 0.5;

/** Posição na escala de 1 a 5, em porcentagem da largura. */
export const scalePercent = (value: number) => ((value - FIRST) / (LAST - FIRST)) * 100;

export interface ScoreRange {
  from: number;
  to: number;
  count: number;
  /** A faixa inteira fica abaixo do limite aprovado para a média, 3,5. */
  isLow: boolean;
}

/** Os limites entre as colunas: 1, 1,5, 2 e assim por diante, até 5. */
export const RANGE_EDGES = Array.from(
  { length: (LAST - FIRST) / STEP + 1 },
  (_, index) => FIRST + index * STEP,
);

/** Escrito uma vez só, para a tela e o PDF explicarem o gráfico do mesmo jeito. */
export const DISTRIBUTION_LEGEND =
  "quantos professores ficaram em cada faixa de meio ponto. Em laranja, as faixas abaixo de 3,5.";

/**
 * Quantos professores ficaram em cada faixa de meio ponto. Quem está no limite entra na faixa de
 * cima, então 3,5 nunca conta como baixo. A última faixa inclui o 5.
 */
export function countByRange(values: number[]): ScoreRange[] {
  const ranges = RANGE_EDGES.slice(0, -1).map((from) => ({
    from,
    to: from + STEP,
    count: 0,
    isLow: from + STEP <= MEAN_THRESHOLD,
  }));
  for (const value of values) {
    // A média de quatro décimos, como 3,5, pode chegar como 3,4999999999999996.
    const exact = Math.round(value * 1000) / 1000;
    const index = Math.min(ranges.length - 1, Math.floor((exact - FIRST) / STEP));
    const range = ranges[index];
    if (range) range.count += 1;
  }
  return ranges;
}

/** 3 e 3,5, sem casa decimal à toa. */
export const edgeLabel = (edge: number) => String(edge).replace(".", ",");

/** Uma coluna em palavras: "de 3 a menos de 3,5: 5 professores". */
export function describeRange({ from, to, count }: ScoreRange) {
  const end = to === LAST ? edgeLabel(to) : `menos de ${edgeLabel(to)}`;
  return `de ${edgeLabel(from)} a ${end}: ${count === 1 ? "1 professor" : `${count} professores`}`;
}

/** O gráfico em palavras, para leitores de tela. As faixas vazias ficam de fora. */
export function describeDistribution(values: number[]) {
  return countByRange(values)
    .filter(({ count }) => count > 0)
    .map(describeRange)
    .join("; ");
}
