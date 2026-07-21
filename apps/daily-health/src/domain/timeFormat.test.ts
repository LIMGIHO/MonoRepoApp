import { describe, expect, it } from 'vitest';

import { formatSecondsAsClock, parseClockToSeconds } from './timeFormat';

describe('formatSecondsAsClock', () => {
  it('1분 미만도 분:초로 보여준다', () => {
    expect(formatSecondsAsClock(45)).toBe('0:45');
    expect(formatSecondsAsClock(5)).toBe('0:05');
    expect(formatSecondsAsClock(0)).toBe('0:00');
  });

  it('분과 초를 나눠 보여준다', () => {
    expect(formatSecondsAsClock(60)).toBe('1:00');
    expect(formatSecondsAsClock(90)).toBe('1:30');
    expect(formatSecondsAsClock(599)).toBe('9:59');
  });

  it('1시간 이상은 시:분:초로 보여준다', () => {
    expect(formatSecondsAsClock(3600)).toBe('1:00:00');
    expect(formatSecondsAsClock(3690)).toBe('1:01:30');
  });

  it('음수나 비정상 값은 0:00으로 처리한다', () => {
    expect(formatSecondsAsClock(-10)).toBe('0:00');
    expect(formatSecondsAsClock(Number.NaN)).toBe('0:00');
  });
});

describe('parseClockToSeconds', () => {
  it('분:초 형태를 초로 바꾼다', () => {
    expect(parseClockToSeconds('1:30')).toBe(90);
    expect(parseClockToSeconds('0:45')).toBe(45);
    expect(parseClockToSeconds('10:00')).toBe(600);
  });

  it('시:분:초 형태도 초로 바꾼다', () => {
    expect(parseClockToSeconds('1:01:30')).toBe(3690);
  });

  it('콜론 없는 숫자는 초로 본다', () => {
    expect(parseClockToSeconds('90')).toBe(90);
    expect(parseClockToSeconds(' 45 ')).toBe(45);
  });

  it('잘못된 입력은 null을 돌려준다', () => {
    expect(parseClockToSeconds('')).toBeNull();
    expect(parseClockToSeconds('abc')).toBeNull();
    expect(parseClockToSeconds('1:ab')).toBeNull();
    expect(parseClockToSeconds('-5')).toBeNull();
  });
});
