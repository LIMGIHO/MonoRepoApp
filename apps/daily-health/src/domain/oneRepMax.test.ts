import { describe, expect, it } from 'vitest';

import { estimateOneRepMax, suggestSetWeights, suggestWeightForReps } from './oneRepMax';

describe('estimateOneRepMax', () => {
  it('Epley 공식으로 1RM을 추정한다', () => {
    expect(estimateOneRepMax(100, 5)).toBeCloseTo(100 * (1 + 5 / 30), 5);
  });

  it('무게가 0 이하면 0을 돌려준다', () => {
    expect(estimateOneRepMax(0, 5)).toBe(0);
    expect(estimateOneRepMax(-10, 5)).toBe(0);
  });

  it('반복이 1 미만이면 1로 취급한다', () => {
    expect(estimateOneRepMax(100, 0)).toBeCloseTo(estimateOneRepMax(100, 1), 5);
  });
});

describe('suggestWeightForReps', () => {
  it('Epley 공식의 역산으로 목표 반복에 맞는 무게를 구한다', () => {
    const oneRepMax = 116.666667; // estimateOneRepMax(100, 5)
    // 100kg 근처로 내려와야 한다(반올림 오차 허용).
    expect(suggestWeightForReps(oneRepMax, 5, 0.5)).toBeGreaterThanOrEqual(99.5);
    expect(suggestWeightForReps(oneRepMax, 5, 0.5)).toBeLessThanOrEqual(100);
  });

  it('지정한 증량 단위로 내림 반올림한다(과도한 무게 제안 방지)', () => {
    // 100 / (1 + 1/30) = 96.774... -> 2.5kg 단위로 내리면 95
    expect(suggestWeightForReps(100, 1, 2.5)).toBe(95);
  });

  it('1RM이 0 이하면 0을 돌려준다', () => {
    expect(suggestWeightForReps(0, 5, 0.5)).toBe(0);
    expect(suggestWeightForReps(-10, 5, 0.5)).toBe(0);
  });

  it('증량 단위가 없거나 0이면 0.5kg 단위를 기본으로 쓴다', () => {
    expect(suggestWeightForReps(100, 5, 0)).toBe(suggestWeightForReps(100, 5, 0.5));
  });
});

describe('suggestSetWeights', () => {
  it('세트별 목표 반복에 맞춰 무게 배열을 만든다', () => {
    const result = suggestSetWeights(120, [5, 5, 5], 2.5);
    expect(result).toHaveLength(3);
    expect(new Set(result).size).toBe(1); // 반복이 같으면 무게도 같다
  });

  it('세트마다 목표 반복이 다르면 무게도 달라진다(피라미드 구성)', () => {
    const result = suggestSetWeights(120, [8, 5, 3], 2.5);
    // 반복이 적을수록(더 무거운 걸 들 수 있는 구간) 제안 무게가 커야 한다.
    expect(result[2]).toBeGreaterThan(result[1]);
    expect(result[1]).toBeGreaterThan(result[0]);
  });

  it('빈 배열이면 빈 배열을 돌려준다', () => {
    expect(suggestSetWeights(120, [], 2.5)).toEqual([]);
  });
});
