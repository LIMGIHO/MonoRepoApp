import { describe, expect, it } from 'vitest';

import { formatSetTargetLabel } from './fiveThreeOneLabel';

describe('5/3/1 세트 라벨', () => {
  it('AMRAP 마지막 세트에만 더하기 기호를 붙인다', () => {
    expect(formatSetTargetLabel({ targetReps: 3, isAmrap: true })).toBe('3+');
  });

  it('일반 세트는 목표 반복만 표시한다', () => {
    expect(formatSetTargetLabel({ targetReps: 5, isAmrap: false })).toBe('5');
  });
});
