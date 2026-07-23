const safeNumber = (value?: number | null): number => (Number.isFinite(value) ? (value as number) : 0);

// Epley formula: 1RM = weight * (1 + reps / 30)
export const estimateOneRepMax = (weightKg: number, reps: number): number => {
  const safeWeight = safeNumber(weightKg);
  const safeReps = Math.max(1, Math.round(reps));
  if (safeWeight <= 0) {
    return 0;
  }
  return safeWeight * (1 + safeReps / 30);
};

/**
 * Epley 공식을 뒤집어, 1RM과 목표 반복 수로부터 그 세트에 맞는 무게를 구한다.
 * 실제로 들 수 있는 무게보다 무겁게 제안하지 않도록 지정한 증량 단위로 내림 반올림한다.
 */
export const suggestWeightForReps = (
  oneRepMaxKg: number,
  reps: number,
  roundToKg = 0.5
): number => {
  const safeOneRepMax = safeNumber(oneRepMaxKg);
  if (safeOneRepMax <= 0) {
    return 0;
  }
  const safeReps = Math.max(1, Math.round(reps));
  const step = roundToKg > 0 ? roundToKg : 0.5;
  const raw = safeOneRepMax / (1 + safeReps / 30);
  return Math.floor(raw / step) * step;
};

/** 세트별 목표 반복 수 배열로부터 세트별 제안 무게 배열을 만든다. */
export const suggestSetWeights = (
  oneRepMaxKg: number,
  repsPerSet: number[],
  roundToKg = 0.5
): number[] => repsPerSet.map((reps) => suggestWeightForReps(oneRepMaxKg, reps, roundToKg));
