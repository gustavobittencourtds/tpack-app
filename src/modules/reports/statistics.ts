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

export function summarize(values: number[]): Statistics | null {
  const n = values.length;
  if (n === 0) return null;

  // Em décimos inteiros, para a moda e os empates não dependerem de erro de ponto flutuante.
  const tenths = values.map((value) => Math.round(value * 10));
  const sorted = [...tenths].sort((a, b) => a - b);

  const mean = tenths.reduce((sum, value) => sum + value, 0) / n / 10;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / n;
  const standardDeviation = Math.sqrt(variance);

  const middle = Math.floor(n / 2);
  const median =
    n % 2 === 0
      ? (Number(sorted[middle - 1]) + Number(sorted[middle])) / 2 / 10
      : Number(sorted[middle]) / 10;

  const counts = new Map<number, number>();
  for (const value of tenths) counts.set(value, (counts.get(value) ?? 0) + 1);
  const highest = Math.max(...counts.values());
  const modes = [...counts.entries()]
    .filter(([, count]) => count === highest)
    .map(([value]) => value / 10)
    .sort((a, b) => a - b);

  const range = (Number(sorted.at(-1)) - Number(sorted[0])) / 10;
  // Na escala de 1 a 5 a média nunca é zero.
  const coefficientOfVariation = (standardDeviation / mean) * 100;

  return { n, mean, standardDeviation, median, modes, range, coefficientOfVariation };
}

/** Nota de um professor em um construto: a média das questões dele. */
export function average(values: number[]) {
  return values.length === 0 ? null : values.reduce((sum, value) => sum + value, 0) / values.length;
}

export function formatNumber(value: number, decimals = 2) {
  return value.toFixed(decimals).replace(".", ",");
}

export function formatModes(modes: number[]) {
  return modes.map((mode) => formatNumber(mode)).join(" e ");
}
