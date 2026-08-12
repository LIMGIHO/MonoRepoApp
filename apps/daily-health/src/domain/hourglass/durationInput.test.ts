import { describe, expect, it } from 'vitest';

import {
  DURATION_PRESETS,
  MAX_DURATION_MS,
  MIN_DURATION_MS,
  parseDurationInput,
  splitDuration,
} from './durationInput';

describe('parseDurationInput', () => {
  it('adds up the three fields', () => {
    expect(parseDurationInput('1', '2', '3')).toBe(3_600_000 + 120_000 + 3_000);
  });

  it('treats blank and junk fields as zero', () => {
    expect(parseDurationInput('', '5', '')).toBe(300_000);
    expect(parseDurationInput('abc', '5', '-')).toBe(300_000);
  });

  it('accepts seconds or minutes past their usual ceiling', () => {
    // 90초라고 적어도 사용자의 의도는 1분 30초다.
    expect(parseDurationInput('', '', '90')).toBe(90_000);
    expect(parseDurationInput('', '90', '')).toBe(5_400_000);
  });

  it('never returns a length the timer cannot run', () => {
    expect(parseDurationInput('', '', '0')).toBe(MIN_DURATION_MS);
    expect(parseDurationInput('', '', '')).toBe(MIN_DURATION_MS);
    expect(parseDurationInput('999', '', '')).toBe(MAX_DURATION_MS);
  });

  it('keeps the digits and drops the sign instead of going backwards', () => {
    expect(parseDurationInput('-1', '-2', '-3')).toBe(parseDurationInput('1', '2', '3'));
    expect(parseDurationInput('', '-', '')).toBe(MIN_DURATION_MS);
  });
});

describe('splitDuration', () => {
  it('breaks milliseconds back into editable fields', () => {
    expect(splitDuration(3_723_000)).toEqual({ hours: '1', minutes: '2', seconds: '3' });
    expect(splitDuration(30_000)).toEqual({ hours: '0', minutes: '0', seconds: '30' });
  });

  it('round-trips through parsing', () => {
    const fields = splitDuration(600_000);
    expect(parseDurationInput(fields.hours, fields.minutes, fields.seconds)).toBe(600_000);
  });
});

describe('DURATION_PRESETS', () => {
  it('offers the quick lengths in ascending order', () => {
    expect(DURATION_PRESETS.map((preset) => preset.ms)).toEqual([30_000, 60_000, 180_000, 300_000, 600_000]);
    expect(DURATION_PRESETS.map((preset) => preset.label)).toEqual(['30초', '1분', '3분', '5분', '10분']);
  });
});
