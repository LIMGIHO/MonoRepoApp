import { describe, expect, it } from 'vitest';

import {
  ALARM_DURATION_OPTIONS,
  buildVibrationPattern,
  DEFAULT_SOUND_DURATION_MS,
  DEFAULT_VIBRATION_DURATION_MS,
  parseAlarmDuration,
} from './alarmSettings';

describe('parseAlarmDuration', () => {
  it('keeps a stored value that is one of the offered lengths', () => {
    expect(parseAlarmDuration('5000', DEFAULT_SOUND_DURATION_MS)).toBe(5_000);
    expect(parseAlarmDuration('0', DEFAULT_SOUND_DURATION_MS)).toBe(0);
  });

  it('falls back when storage holds nothing or something unusable', () => {
    expect(parseAlarmDuration(null, DEFAULT_SOUND_DURATION_MS)).toBe(3_000);
    expect(parseAlarmDuration('', DEFAULT_SOUND_DURATION_MS)).toBe(3_000);
    expect(parseAlarmDuration('abc', DEFAULT_SOUND_DURATION_MS)).toBe(3_000);
    expect(parseAlarmDuration('-1000', DEFAULT_SOUND_DURATION_MS)).toBe(3_000);
    expect(parseAlarmDuration('7500', DEFAULT_SOUND_DURATION_MS)).toBe(3_000);
  });

  it('defaults the completion sound to three seconds', () => {
    expect(DEFAULT_SOUND_DURATION_MS).toBe(3_000);
    expect(ALARM_DURATION_OPTIONS).toContain(DEFAULT_SOUND_DURATION_MS);
    expect(ALARM_DURATION_OPTIONS).toContain(DEFAULT_VIBRATION_DURATION_MS);
  });
});

describe('buildVibrationPattern', () => {
  it('returns nothing to play when the length is zero', () => {
    expect(buildVibrationPattern(0)).toEqual([]);
  });

  it('fills the requested length with alternating buzz and pause', () => {
    const pattern = buildVibrationPattern(3_000);

    expect(pattern[0]).toBe(0);
    // 첫 항목은 시작 지연이라 진동 길이에 포함되지 않는다.
    expect(pattern.slice(1).reduce((total, span) => total + span, 0)).toBe(3_000);
  });

  it('never overshoots the requested length', () => {
    for (const durationMs of [1_000, 5_000, 10_000]) {
      const total = buildVibrationPattern(durationMs).slice(1).reduce((sum, span) => sum + span, 0);
      expect(total).toBe(durationMs);
    }
  });

  it('buzzes for a short request instead of rounding it away', () => {
    const pattern = buildVibrationPattern(200);

    expect(pattern).toEqual([0, 200]);
  });
});
