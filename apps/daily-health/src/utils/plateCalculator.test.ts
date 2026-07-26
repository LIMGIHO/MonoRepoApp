import { describe, expect, it } from 'vitest';
import { calculatePlates, formatPlateSummary } from './plateCalculator';

describe('원판 계산기', () => {
  it('봉 무게와 대칭 원판으로 만들 수 있는 가장 가까운 세팅을 선택한다', () => {
    const result = calculatePlates(85, 15.5);

    expect(result.plates).toEqual([
      { weight: 20, count: 1 },
      { weight: 10, count: 1 },
      { weight: 5, count: 1 },
    ]);
    expect(result.loadedWeight).toBe(85.5);
    expect(result.difference).toBe(0.5);
  });

  it('좁은 세트 칸에서도 원판 개수가 줄바꿈되지 않도록 압축해 표시한다', () => {
    expect(formatPlateSummary({
      plates: [{ weight: 1.25, count: 1 }],
      remainder: 0,
      weightPerSide: 1.25,
      loadedWeight: 22.5,
      difference: 0,
    })).toBe('1.25kg×1');
  });
});
