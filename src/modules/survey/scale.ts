export const SCALE_MIN = 1;
export const SCALE_MAX = 5;
const SCALE_STEP = 0.1;

function normalize(value: number) {
  const clamped = Math.min(SCALE_MAX, Math.max(SCALE_MIN, value));
  // Arredonda em décimos, para evitar valores como 3.3000000000000003.
  return (Math.round(clamped * 10) / 10).toFixed(1);
}

/** Converte a posição na barra, de 0 a 1, em um valor da escala. */
export function valueFromRatio(ratio: number) {
  return normalize(SCALE_MIN + ratio * (SCALE_MAX - SCALE_MIN));
}

export function ratioFromValue(value: string) {
  return (Number(value) - SCALE_MIN) / (SCALE_MAX - SCALE_MIN);
}

export function stepValue(value: string, direction: 1 | -1) {
  return normalize(Number(value) + direction * SCALE_STEP);
}

export function normalizeScaleInput(value: string) {
  return normalize(Number(value));
}

export function formatScale(value: string) {
  return Number(value).toFixed(1).replace(".", ",");
}
