import { describe, expect, it } from 'vitest';

import { diffPlateCounts, formatPlateDiffLabel } from './platesDiff';

const p = (weight: number, count: number) => ({ weight, count });

describe('diffPlateCounts', () => {
  it('새로 끼워야 하는 원판만 added로 표시한다', () => {
    // 직전 세트: 10kg 1장 → 이번 세트: 10kg 1장 + 5kg 1장
    const result = diffPlateCounts([p(10, 1)], [p(10, 1), p(5, 1)]);

    expect(result).toEqual([
      { weight: 10, count: 1, delta: 0, status: 'same' },
      { weight: 5, count: 1, delta: 1, status: 'added' },
    ]);
  });

  it('빼야 하는 원판은 removed로 표시하고 개수를 0으로 남긴다', () => {
    const result = diffPlateCounts([p(10, 1), p(5, 1)], [p(10, 1)]);

    expect(result).toEqual([
      { weight: 10, count: 1, delta: 0, status: 'same' },
      { weight: 5, count: 0, delta: -1, status: 'removed' },
    ]);
  });

  it('같은 원판이 늘어나면 added로 본다', () => {
    const result = diffPlateCounts([p(20, 1)], [p(20, 2)]);

    expect(result).toEqual([{ weight: 20, count: 2, delta: 1, status: 'added' }]);
  });

  it('같은 원판이 줄어들면 removed로 본다', () => {
    const result = diffPlateCounts([p(20, 2)], [p(20, 1)]);

    expect(result).toEqual([{ weight: 20, count: 1, delta: -1, status: 'removed' }]);
  });

  it('직전 세트가 없으면 강조하지 않는다', () => {
    const result = diffPlateCounts(null, [p(20, 2), p(5, 1)]);

    expect(result.every((entry) => entry.status === 'same')).toBe(true);
  });

  it('무거운 원판부터 정렬한다', () => {
    const result = diffPlateCounts(null, [p(2.5, 1), p(20, 2), p(10, 1)]);

    expect(result.map((entry) => entry.weight)).toEqual([20, 10, 2.5]);
  });

  it('변화가 없으면 모두 same이다', () => {
    const result = diffPlateCounts([p(20, 2)], [p(20, 2)]);

    expect(result).toEqual([{ weight: 20, count: 2, delta: 0, status: 'same' }]);
  });

  it('빈 봉으로 바뀌면 모든 원판이 removed가 된다', () => {
    const result = diffPlateCounts([p(20, 1), p(5, 1)], []);

    expect(result).toEqual([
      { weight: 20, count: 0, delta: -1, status: 'removed' },
      { weight: 5, count: 0, delta: -1, status: 'removed' },
    ]);
  });
});

describe('formatPlateDiffLabel', () => {
  // 부호는 더 이상 텍스트에 넣지 않는다. "-2.5kg×1"이 "2.5kg짜리 1장을 빼라"인지
  // "총 무게에서 2.5kg을 빼라"인지 헷갈린다는 피드백으로, 증감 여부는 아이콘 배지가
  // 전담하고 텍스트는 항상 "지금 다뤄야 할 장수"만 담백하게 쓴다.
  it('변화가 없으면 지금 끼울 개수를 그대로 쓴다', () => {
    expect(formatPlateDiffLabel({ weight: 10, count: 1, delta: 0, status: 'same' })).toBe('10kg×1');
  });

  it('새로 끼울 원판은 추가할 장수를 쓴다', () => {
    expect(formatPlateDiffLabel({ weight: 5, count: 1, delta: 1, status: 'added' })).toBe('5kg×1');
  });

  it('빼야 할 원판은 뺄 장수를 쓴다', () => {
    expect(formatPlateDiffLabel({ weight: 2.5, count: 0, delta: -1, status: 'removed' })).toBe('2.5kg×1');
  });

  it('여러 장을 뺄 때도 뺄 장수를 쓴다', () => {
    expect(formatPlateDiffLabel({ weight: 20, count: 1, delta: -2, status: 'removed' })).toBe('20kg×2');
  });
});
