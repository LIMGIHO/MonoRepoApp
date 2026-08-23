import { describe, expect, it } from 'vitest';

import { CIRCLE_GAP, resolveMeasuredSetCircleLayout } from './setCircleLayout';

const FALLBACK = { columns: 5, gap: CIRCLE_GAP, circleSize: 50 };

/**
 * 폭을 미리 추측해 계산하던 방식은 기기마다 실제 여백이 달라 어긋났다.
 * 대신 onLayout으로 실측한 그리드 폭을 그대로 5등분한다 — 기기·폰트·
 * 원판 패널 유무와 무관하게 항상 정확히 맞는다.
 */
describe('resolveMeasuredSetCircleLayout', () => {
  it('실측 폭을 5등분해 원형 5개가 정확히 한 줄에 들어가게 한다', () => {
    const { circleSize, gap, columns } = resolveMeasuredSetCircleLayout(275, FALLBACK);
    expect(columns).toBe(5);
    expect(5 * (circleSize + gap)).toBeLessThanOrEqual(275);
  });

  it('원판 패널이 없어 그리드가 더 넓게 측정되면 원형도 커진다', () => {
    const narrow = resolveMeasuredSetCircleLayout(275, FALLBACK).circleSize;
    const wide = resolveMeasuredSetCircleLayout(365, FALLBACK).circleSize;
    expect(wide).toBeGreaterThan(narrow);
  });

  it('아직 측정 전(null)이면 폴백 값을 그대로 쓴다', () => {
    expect(resolveMeasuredSetCircleLayout(null, FALLBACK)).toEqual(FALLBACK);
  });

  it('컬럼 수는 항상 5다', () => {
    expect(resolveMeasuredSetCircleLayout(500, FALLBACK).columns).toBe(5);
  });
});
