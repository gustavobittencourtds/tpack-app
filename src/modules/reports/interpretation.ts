import { formatModes, formatNumber, type Statistics } from "./statistics";

/**
 * Textos e limites do sistema aprovado no TCC (round.tsx da v1), preservados sem alteração.
 * A única correção é a moda com empates: a v1 calculava NaN e sempre dizia que ela representava
 * o grupo. Aqui vale a moda mais distante da média.
 */
export const MEAN_THRESHOLD = 3.5;
const STANDARD_DEVIATION_THRESHOLD = 1;
const DISTANCE_THRESHOLD = 0.5;
const RANGE_THRESHOLD = 2;
const COEFFICIENT_OF_VARIATION_THRESHOLD = 20;

type MetricKey =
  "mean" | "standardDeviation" | "median" | "mode" | "range" | "coefficientOfVariation";

interface MetricTexts {
  name: string;
  definition: string;
  /** Quando a métrica chama atenção, em palavras, para o guia. */
  attention: string;
  /** Interpretação e sugestão quando a métrica chama atenção. */
  high: [string, string];
  low: [string, string];
}

export const METRIC_TEXTS: Record<MetricKey, MetricTexts> = {
  mean: {
    name: "Média",
    definition: "Este é o valor médio das respostas.",
    attention: `Abaixo de ${formatNumber(MEAN_THRESHOLD, 1)}`,
    high: [
      "Uma média baixa indica que o grupo não se sente confiante.",
      "Considere oferecer treinamentos ou suporte para fortalecer essa prática entre os professores.",
    ],
    low: [
      "Uma média alta mostra segurança na prática.",
      "Continue incentivando e aprimorando essa prática, pois está bem consolidada.",
    ],
  },
  standardDeviation: {
    name: "Desvio padrão",
    definition: "Mostra o quanto as respostas variaram.",
    attention: `Acima de ${formatNumber(STANDARD_DEVIATION_THRESHOLD, 0)}`,
    high: [
      "Se for alto, significa que há muitas opiniões diferentes.",
      "Promova discussões para alinhar as percepções.",
    ],
    low: [
      "Se for baixo, todos responderam de forma parecida.",
      "O grupo está alinhado; aproveite para consolidar essa prática.",
    ],
  },
  median: {
    name: "Mediana",
    definition: 'Representa a resposta do "meio".',
    attention: `A mais de ${formatNumber(DISTANCE_THRESHOLD, 1)} da média`,
    high: [
      "Se for muito diferente da média, pode haver algumas respostas muito altas ou muito baixas.",
      "Analise os extremos (respostas muito altas ou muito baixas) para entender as divergências.",
    ],
    low: [
      "A maioria das respostas está próxima da média, indicando consistência.",
      "A consistência das respostas sugere que o grupo está alinhado.",
    ],
  },
  mode: {
    name: "Moda",
    definition: "É a resposta mais comum.",
    attention: `A mais de ${formatNumber(DISTANCE_THRESHOLD, 1)} da média`,
    high: [
      "Quando está longe da média, indica que a resposta mais escolhida não representa o grupo todo.",
      "Identifique os motivos pelos quais a resposta mais comum não reflete o grupo.",
    ],
    low: [
      "A resposta mais comum reflete bem a opinião do grupo.",
      "A resposta mais comum é representativa; use-a como base para decisões.",
    ],
  },
  range: {
    name: "Amplitude",
    definition: "Diferença entre a menor e a maior resposta.",
    attention: `Acima de ${formatNumber(RANGE_THRESHOLD, 0)}`,
    high: [
      "Uma amplitude grande mostra que as percepções são muito variadas.",
      "Promova discussões para entender as diferentes percepções e buscar consenso.",
    ],
    low: [
      "As respostas estão próximas, mostrando que o grupo pensa de forma semelhante.",
      "O grupo está alinhado; aproveite para fortalecer essa prática.",
    ],
  },
  coefficientOfVariation: {
    name: "Coeficiente de variação",
    definition: "Indica a variação proporcional.",
    attention: `Acima de ${COEFFICIENT_OF_VARIATION_THRESHOLD}%`,
    high: [
      "Quanto maior o CV, mais diferentes são as respostas.",
      "Identifique as causas da divergência e promova ações para alinhar as percepções.",
    ],
    low: [
      "Um valor baixo mostra que o grupo pensa parecido.",
      "O grupo está alinhado; consolide essa prática.",
    ],
  },
};

export interface MetricReading {
  key: MetricKey;
  name: string;
  value: string;
  definition: string;
  interpretation: string;
  suggestion: string;
}

function reading(key: MetricKey, value: string, isHigh: boolean): MetricReading {
  const { name, definition, high, low } = METRIC_TEXTS[key];
  const [interpretation, suggestion] = isHigh ? high : low;
  return { key, name, value, definition, interpretation, suggestion };
}

export function interpret(statistics: Statistics): MetricReading[] {
  const { mean, standardDeviation, median, modes, range, coefficientOfVariation } = statistics;
  const farthestModeDistance = Math.max(...modes.map((mode) => Math.abs(mode - mean)));

  return [
    reading("mean", formatNumber(mean), mean < MEAN_THRESHOLD),
    reading(
      "standardDeviation",
      formatNumber(standardDeviation),
      standardDeviation > STANDARD_DEVIATION_THRESHOLD,
    ),
    reading("median", formatNumber(median), Math.abs(median - mean) > DISTANCE_THRESHOLD),
    reading("mode", formatModes(modes), farthestModeDistance > DISTANCE_THRESHOLD),
    reading("range", formatNumber(range), range > RANGE_THRESHOLD),
    reading(
      "coefficientOfVariation",
      `${formatNumber(coefficientOfVariation)}%`,
      coefficientOfVariation > COEFFICIENT_OF_VARIATION_THRESHOLD,
    ),
  ];
}
