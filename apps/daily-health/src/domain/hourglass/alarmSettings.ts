export const ALARM_DURATION_OPTIONS = [0, 1_000, 3_000, 5_000, 10_000] as const;

export const DEFAULT_SOUND_DURATION_MS = 3_000;
export const DEFAULT_VIBRATION_DURATION_MS = 3_000;

const BUZZ_MS = 400;
const PAUSE_MS = 200;

/** 저장된 값이 우리가 제안한 길이가 아니면 믿지 않고 기본값으로 돌아간다. */
export const parseAlarmDuration = (raw: string | null, fallback: number): number => {
  if (raw === null || raw.trim() === '') {
    return fallback;
  }

  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return (ALARM_DURATION_OPTIONS as readonly number[]).includes(parsed) ? parsed : fallback;
};

/**
 * react-native Vibration이 받는 [시작 지연, 진동, 정지, 진동, ...] 배열을 만든다.
 * 요청한 길이를 넘기지 않도록 마지막 구간을 잘라 맞춘다.
 */
export const buildVibrationPattern = (durationMs: number): number[] => {
  if (durationMs <= 0) {
    return [];
  }

  const pattern: number[] = [0];
  let remaining = durationMs;
  let buzzing = true;

  while (remaining > 0) {
    const span = Math.min(remaining, buzzing ? BUZZ_MS : PAUSE_MS);
    pattern.push(span);
    remaining -= span;
    buzzing = !buzzing;
  }

  return pattern;
};
