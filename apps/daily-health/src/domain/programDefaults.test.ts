import { describe, expect, it } from 'vitest';

import type { WorkoutProgram } from './entities/program';
import { STRENGTH_CYCLE_PROGRAM_NAME } from './programTemplates/strengthCycle';
import { isDefaultProgramName, planDefaultProgramCleanup } from './programDefaults';

const program = (
  id: string,
  name: string,
  updatedAt: number,
  isDefault?: boolean
): WorkoutProgram =>
  ({
    id,
    name,
    splitCount: 2,
    days: [],
    settings: {} as WorkoutProgram['settings'],
    createdAt: 1,
    updatedAt,
    ...(isDefault === undefined ? {} : { isDefault }),
  }) satisfies WorkoutProgram;

describe('isDefaultProgramName', () => {
  it('treats the legacy StrongLifts names as default programs', () => {
    expect(isDefaultProgramName('StrongLifts 5x5')).toBe(true);
    expect(isDefaultProgramName('5x5 베이식 프로그램')).toBe(true);
  });

  it('treats the strength cycle starter as a default program', () => {
    expect(isDefaultProgramName(STRENGTH_CYCLE_PROGRAM_NAME)).toBe(true);
  });

  it('does not treat a user program as a default program', () => {
    expect(isDefaultProgramName('내 상하체 분할')).toBe(false);
  });
});

describe('planDefaultProgramCleanup', () => {
  it('keeps only the most recently updated copy of a duplicated default program', () => {
    const result = planDefaultProgramCleanup([
      program('a', 'StrongLifts 5x5', 100),
      program('b', 'StrongLifts 5x5', 300),
      program('c', 'StrongLifts 5x5', 200),
    ]);

    expect(result.keep.map((p) => p.id)).toEqual(['b']);
    expect(result.deleteIds.sort()).toEqual(['a', 'c']);
  });

  it('never deletes user programs that share a name', () => {
    const result = planDefaultProgramCleanup([
      program('a', '내 상하체 분할', 100),
      program('b', '내 상하체 분할', 200),
    ]);

    expect(result.deleteIds).toEqual([]);
    expect(result.keep.map((p) => p.id)).toEqual(['a', 'b']);
  });

  it('collapses duplicates into the position of the first copy', () => {
    const result = planDefaultProgramCleanup([
      program('user-1', '내 프로그램', 10),
      program('dup-old', 'StrongLifts 5x5', 100),
      program('user-2', '다른 프로그램', 20),
      program('dup-new', 'StrongLifts 5x5', 300),
    ]);

    expect(result.keep.map((p) => p.id)).toEqual(['user-1', 'dup-new', 'user-2']);
  });

  it('사용자가 기본 프로그램과 같은 이름으로 만든 프로그램은 지우지 않는다', () => {
    const result = planDefaultProgramCleanup([
      program('seeded', 'StrongLifts 5x5', 100, true),
      program('mine', 'StrongLifts 5x5', 300, false),
    ]);

    expect(result.deleteIds).toEqual([]);
    expect(result.keep.map((p) => p.id)).toEqual(['seeded', 'mine']);
  });

  it('사용자가 만든 사본이 여러 개여도 모두 남긴다', () => {
    const result = planDefaultProgramCleanup([
      program('mine-1', 'StrongLifts 5x5', 100, false),
      program('mine-2', 'StrongLifts 5x5', 200, false),
      program('mine-3', 'StrongLifts 5x5', 300, false),
    ]);

    expect(result.deleteIds).toEqual([]);
  });

  it('앱이 만든 중복만 골라 지운다', () => {
    const result = planDefaultProgramCleanup([
      program('seeded-old', 'StrongLifts 5x5', 100, true),
      program('mine', 'StrongLifts 5x5', 150, false),
      program('seeded-new', 'StrongLifts 5x5', 300, true),
    ]);

    expect(result.deleteIds).toEqual(['seeded-old']);
    expect(result.keep.map((p) => p.id)).toEqual(['seeded-new', 'mine']);
  });

  it('isDefault 표시가 없는 옛 데이터는 앱이 만든 것으로 본다', () => {
    const result = planDefaultProgramCleanup([
      program('legacy-old', 'StrongLifts 5x5', 100),
      program('legacy-new', 'StrongLifts 5x5', 300),
    ]);

    expect(result.deleteIds).toEqual(['legacy-old']);
  });

  it('reports nothing to delete when there are no duplicates', () => {
    const result = planDefaultProgramCleanup([
      program('a', 'StrongLifts 5x5', 100),
      program('b', '내 프로그램', 200),
    ]);

    expect(result.deleteIds).toEqual([]);
  });
});
