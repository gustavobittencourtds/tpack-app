import { formatModes, formatNumber, hasNoRepeatedAnswer, type Statistics } from "./statistics";

/**
 * Textos e limites do sistema aprovado no TCC (round.tsx da v1), preservados sem alteração. As
 * correções da v2 não mudam nenhum deles:
 * - moda com empates: a v1 calculava NaN e sempre dizia que ela representava o grupo. Aqui vale a
 *   moda mais distante da média;
 * - textos próprios, no fim do arquivo, para os casos em que os aprovados se contradiriam ou
 *   afirmariam algo que as respostas não mostram.
 */
export const MEAN_THRESHOLD = 3.5;
export const STANDARD_DEVIATION_THRESHOLD = 1;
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

/** Métricas cujo texto aprovado diz se o grupo pensa parecido. */
type AgreementKey = "standardDeviation" | "median" | "range" | "coefficientOfVariation";

const AGREEMENT_TEXTS: Record<AgreementKey, { label: string; opening: string }> = {
  standardDeviation: {
    label: "o desvio padrão",
    opening: "As respostas ficaram, em geral, perto da média",
  },
  median: { label: "a mediana", opening: "A mediana está próxima da média" },
  range: { label: "a amplitude", opening: "A menor e a maior resposta estão próximas" },
  coefficientOfVariation: {
    label: "o coeficiente de variação",
    opening: "A variação é pequena em relação à média",
  },
};

const SINGLE_ANSWER_TEXTS: [string, string] = [
  "Há só uma resposta, então ainda não dá para comparar os professores.",
  "Use esta métrica a partir de duas respostas.",
];

const NO_MODE_TEXTS: [string, string] = [
  "Nenhuma resposta se repetiu, então não há uma resposta mais comum.",
  "Use a média e a mediana para entender o grupo.",
];

const listFormatter = new Intl.ListFormat("pt-BR", { type: "conjunction" });

/** Uma métrica não chama atenção, mas outras chamam: dizer que o grupo está alinhado as negaria. */
function partialAgreementTexts(key: AgreementKey, divergent: AgreementKey[]): [string, string] {
  const labels = listFormatter.format(divergent.map((item) => AGREEMENT_TEXTS[item].label));
  const verb = divergent.length === 1 ? "aponta" : "apontam";
  return [
    `${AGREEMENT_TEXTS[key].opening}, mas ${labels} ${verb} diferenças no grupo.`,
    "Entenda essas diferenças antes de considerar o grupo alinhado.",
  ];
}

export function interpret(statistics: Statistics): MetricReading[] {
  const { n, mean, standardDeviation, median, modes, range, coefficientOfVariation } = statistics;
  const farthestModeDistance = Math.max(...modes.map((mode) => Math.abs(mode - mean)));

  const isHigh: Record<MetricKey, boolean> = {
    mean: mean < MEAN_THRESHOLD,
    standardDeviation: standardDeviation > STANDARD_DEVIATION_THRESHOLD,
    median: Math.abs(median - mean) > DISTANCE_THRESHOLD,
    mode: farthestModeDistance > DISTANCE_THRESHOLD,
    range: range > RANGE_THRESHOLD,
    coefficientOfVariation: coefficientOfVariation > COEFFICIENT_OF_VARIATION_THRESHOLD,
  };
  const divergent = (Object.keys(AGREEMENT_TEXTS) as AgreementKey[]).filter((key) => isHigh[key]);

  function texts(key: MetricKey): [string, string] {
    if (key === "mean") return METRIC_TEXTS.mean[isHigh.mean ? "high" : "low"];
    if (n === 1) return SINGLE_ANSWER_TEXTS;
    if (key === "mode" && hasNoRepeatedAnswer(statistics)) return NO_MODE_TEXTS;
    if (isHigh[key]) return METRIC_TEXTS[key].high;
    if (key !== "mode" && divergent.length > 0) return partialAgreementTexts(key, divergent);
    return METRIC_TEXTS[key].low;
  }

  function reading(key: MetricKey, value: string): MetricReading {
    const { name, definition } = METRIC_TEXTS[key];
    const [interpretation, suggestion] = texts(key);
    return { key, name, value, definition, interpretation, suggestion };
  }

  return [
    reading("mean", formatNumber(mean)),
    reading("standardDeviation", formatNumber(standardDeviation)),
    reading("median", formatNumber(median)),
    reading("mode", formatModes(statistics)),
    reading("range", formatNumber(range)),
    reading("coefficientOfVariation", `${formatNumber(coefficientOfVariation)}%`),
  ];
}
