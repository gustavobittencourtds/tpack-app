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

export interface MetricReading {
  key: "mean" | "standardDeviation" | "median" | "mode" | "range" | "coefficientOfVariation";
  name: string;
  value: string;
  definition: string;
  interpretation: string;
  suggestion: string;
}

function reading(
  key: MetricReading["key"],
  name: string,
  value: string,
  definition: string,
  isHigh: boolean,
  high: [string, string],
  low: [string, string],
): MetricReading {
  const [interpretation, suggestion] = isHigh ? high : low;
  return { key, name, value, definition, interpretation, suggestion };
}

export function interpret(statistics: Statistics): MetricReading[] {
  const { mean, standardDeviation, median, modes, range, coefficientOfVariation } = statistics;
  const farthestModeDistance = Math.max(...modes.map((mode) => Math.abs(mode - mean)));

  return [
    reading(
      "mean",
      "Média",
      formatNumber(mean),
      "Este é o valor médio das respostas.",
      mean < MEAN_THRESHOLD,
      [
        "Uma média baixa indica que o grupo não se sente confiante.",
        "Considere oferecer treinamentos ou suporte para fortalecer essa prática entre os professores.",
      ],
      [
        "Uma média alta mostra segurança na prática.",
        "Continue incentivando e aprimorando essa prática, pois está bem consolidada.",
      ],
    ),
    reading(
      "standardDeviation",
      "Desvio padrão",
      formatNumber(standardDeviation),
      "Mostra o quanto as respostas variaram.",
      standardDeviation > STANDARD_DEVIATION_THRESHOLD,
      [
        "Se for alto, significa que há muitas opiniões diferentes.",
        "Promova discussões para alinhar as percepções.",
      ],
      [
        "Se for baixo, todos responderam de forma parecida.",
        "O grupo está alinhado; aproveite para consolidar essa prática.",
      ],
    ),
    reading(
      "median",
      "Mediana",
      formatNumber(median),
      'Representa a resposta do "meio".',
      Math.abs(median - mean) > DISTANCE_THRESHOLD,
      [
        "Se for muito diferente da média, pode haver algumas respostas muito altas ou muito baixas.",
        "Analise os extremos (respostas muito altas ou muito baixas) para entender as divergências.",
      ],
      [
        "A maioria das respostas está próxima da média, indicando consistência.",
        "A consistência das respostas sugere que o grupo está alinhado.",
      ],
    ),
    reading(
      "mode",
      "Moda",
      formatModes(modes),
      "É a resposta mais comum.",
      farthestModeDistance > DISTANCE_THRESHOLD,
      [
        "Quando está longe da média, indica que a resposta mais escolhida não representa o grupo todo.",
        "Identifique os motivos pelos quais a resposta mais comum não reflete o grupo.",
      ],
      [
        "A resposta mais comum reflete bem a opinião do grupo.",
        "A resposta mais comum é representativa; use-a como base para decisões.",
      ],
    ),
    reading(
      "range",
      "Amplitude",
      formatNumber(range),
      "Diferença entre a menor e a maior resposta.",
      range > RANGE_THRESHOLD,
      [
        "Uma amplitude grande mostra que as percepções são muito variadas.",
        "Promova discussões para entender as diferentes percepções e buscar consenso.",
      ],
      [
        "As respostas estão próximas, mostrando que o grupo pensa de forma semelhante.",
        "O grupo está alinhado; aproveite para fortalecer essa prática.",
      ],
    ),
    reading(
      "coefficientOfVariation",
      "Coeficiente de variação",
      `${formatNumber(coefficientOfVariation)}%`,
      "Indica a variação proporcional.",
      coefficientOfVariation > COEFFICIENT_OF_VARIATION_THRESHOLD,
      [
        "Quanto maior o CV, mais diferentes são as respostas.",
        "Identifique as causas da divergência e promova ações para alinhar as percepções.",
      ],
      [
        "Um valor baixo mostra que o grupo pensa parecido.",
        "O grupo está alinhado; consolide essa prática.",
      ],
    ),
  ];
}
