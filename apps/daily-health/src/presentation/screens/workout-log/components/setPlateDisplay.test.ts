import { describe, expect, it } from 'vitest';

import { resolveCurrentSetIndex } from './setPlateDisplay';

const sets = (...specs: Array<[status: string, weight: number]>) =>
  specs.map(([status, weightKg], index) => ({
    id: `s${index}`,
    setNumber: index + 1,
    status,
    actualWeightKg: weightKg,
  })) as never;

describe('resolveCurrentSetIndex', () => {
  it('완료하지 않은 첫 세트를 현재 세트로 본다', () => {
    expect(resolveCurrentSetIndex(sets(['completed', 60], ['completed', 60], ['pending', 65]))).toBe(2);
  });

  it('실패한 세트는 이미 수행한 것으로 보고 넘어간다', () => {
    expect(resolveCurrentSetIndex(sets(['failed', 60], ['pending', 60]))).toBe(1);
  });

  it('건너뛴 세트도 넘어간다', () => {
    expect(resolveCurrentSetIndex(sets(['skipped', 60], ['pending', 60]))).toBe(1);
  });

  it('모든 세트를 마쳤으면 현재 세트가 없다', () => {
    expect(resolveCurrentSetIndex(sets(['completed', 60], ['completed', 60]))).toBe(-1);
  });

  it('세트가 없으면 현재 세트가 없다', () => {
    expect(resolveCurrentSetIndex(sets())).toBe(-1);
  });
});
