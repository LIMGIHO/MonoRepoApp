export const MIN_DURATION_MS = 1_000;
export const MAX_DURATION_MS = 86_400_000;

export type DurationPreset = {
  label: string;
  ms: number;
};

export const DURATION_PRESETS: DurationPreset[] = [
  { label: '30초', ms: 30_000 },
  { label: '1분', ms: 60_000 },
  { label: '3분', ms: 180_000 },
  { label: '5분', ms: 300_000 },
  { label: '10분', ms: 600_000 },
];

export type DurationFields = {
  hours: string;
  minutes: string;
  seconds: string;
};

/** 숫자가 아닌 입력은 0으로 본다. 부호는 무시해 뒤로 가는 시간을 막는다. */
const toCount = (raw: string): number => {
  const digits = raw.replace(/[^0-9]/g, '');
  if (digits === '') {
    return 0;
  }
  const parsed = Number(digits);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * 세 칸을 그대로 더한다. 60을 넘겨 적어도 자르지 않는다 — "90초"라고 쓴 사람의
 * 뜻은 1분 30초지, 오류가 아니다. 타이머가 감당할 범위로만 맞춘다.
 */
export const parseDurationInput = (
  hours: string,
  minutes: string,
  seconds: string,
): number => {
  const total = toCount(hours) * 3_600_000 + toCount(minutes) * 60_000 + toCount(seconds) * 1_000;
  return Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, total));
};

export const splitDuration = (durationMs: number): DurationFields => {
  const totalSeconds = Math.max(0, Math.round(durationMs / 1_000));
  return {
    hours: String(Math.floor(totalSeconds / 3_600)),
    minutes: String(Math.floor((totalSeconds % 3_600) / 60)),
    seconds: String(totalSeconds % 60),
  };
};
