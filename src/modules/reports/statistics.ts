/**
 * Estatísticas do sistema aprovado no TCC (report.ts da v1). Não mude fórmulas sem decisão
 * explícita: o desvio padrão é populacional, dividido por n, e a moda devolve todos os empates.
 */
export interface Statistics {
  n: number;
  mean: number;
  standardDeviation: number;
  median: number;
  modes: number[];
  range: number;
  /** Em porcentagem. */
  coefficientOfVariation: number;
}

/**
 * As contas usam milionésimos inteiros, para a moda, os empates e os limites não dependerem de erro
 * de ponto flutuante. Não arredonde para décimos: a nota de um construto é uma média, como 3,475.
 */
const UNITS = 1_000_000;

export function summarize(values: number[]): Statistics | null {
  const n = values.length;
  if (n === 0) return null;

  const units = values.map((value) => Math.round(value * UNITS));
  const sorted = [...units].sort((a, b) => a - b);

  const mean = units.reduce((sum, value) => sum + value, 0) / n / UNITS;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
  const standardDeviation = Math.sqrt(variance);

  const middle = Math.floor(n / 2);
  const median =
    n % 2 === 0
      ? (Number(sorted[middle - 1]) + Number(sorted[middle])) / 2 / UNITS
      : Number(sorted[middle]) / UNITS;

  const counts = new Map<number, number>();
  for (const value of units) counts.set(value, (counts.get(value) ?? 0) + 1);
  const highest = Math.max(...counts.values());
  const modes = [...counts.entries()]
    .filter(([, count]) => count === highest)
    .map(([value]) => value / UNITS)
    .sort((a, b) => a - b);

  const range = (Number(sorted.at(-1)) - Number(sorted[0])) / UNITS;
  // Na escala de 1 a 5 a média nunca é zero.
  const coefficientOfVariation = (standardDeviation / mean) * 100;

  return { n, mean, standardDeviation, median, modes, range, coefficientOfVariation };
}

/** Nota de um professor em um construto: a média das questões dele. */
export function average(values: number[]) {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Arredonda a metade para cima. Só com `toFixed`, a média 4,675 sairia como 4,67. */
export function formatNumber(value: number, decimals = 2) {
  const scale = 10 ** decimals;
  const units = Math.round(value * UNITS);
  const rounded = Math.round(units / (UNITS / scale)) / scale;
  return rounded.toFixed(decimals).replace(".", ",");
}

/** Todas as respostas são diferentes. Com uma só resposta, não há o que comparar. */
export function hasNoRepeatedAnswer({ n, modes }: Pick<Statistics, "n" | "modes">) {
  return n > 1 && modes.length === n;
}

/**
 * Com a escala de 0,1 e poucas respostas, é comum nenhuma se repetir, e a lista de empates seria a
 * lista de todas as respostas. Com duas respostas, a lista continua como na Figura A.13 do artigo.
 */
export function formatModes(statistics: Pick<Statistics, "n" | "modes">) {
  if (statistics.n > 2 && hasNoRepeatedAnswer(statistics)) return "Sem moda";
  return statistics.modes.map((mode) => formatNumber(mode)).join(" e ");
}

/** Diferença entre duas notas, com o sinal. Só some quando a tela mostraria zero. */
export function differenceLabel(difference: number) {
  if (Math.abs(difference) < 0.005) return "Sem diferença";
  return `${difference > 0 ? "+" : "−"}${formatNumber(Math.abs(difference))}`;
}
