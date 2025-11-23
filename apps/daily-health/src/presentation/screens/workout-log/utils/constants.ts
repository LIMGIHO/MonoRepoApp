import type { PerceivedIntensity } from '../../../../domain/entities/workoutLog';

export const DEFAULT_WEIGHT_INCREMENT = 0.5;

export const INTENSITY_OPTIONS: Array<{ value: PerceivedIntensity; label: string }> = [
  { value: 'easy', label: '가볍게' },
  { value: 'normal', label: '보통' },
  { value: 'hard', label: '힘듦' },
  { value: 'extreme', label: '한계' },
];

export const INTENSITY_LABELS: Record<PerceivedIntensity, string> = INTENSITY_OPTIONS.reduce(
  (acc, cur) => ({ ...acc, [cur.value]: cur.label }),
  {} as Record<PerceivedIntensity, string>
);
