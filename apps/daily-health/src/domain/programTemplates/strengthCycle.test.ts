import { describe, expect, it } from 'vitest';

import type { WorkoutProgram } from '../entities/program';
import { STRENGTH_CYCLE_PROGRAM_NAME, refreshStrengthCyclePresentation } from './strengthCycle';

const legacyProgram = {
  id: 'official-strength-cycle',
  name: '5/3/1 FSL 5×5 근력 4일',
  splitCount: 4,
  days: [],
  settings: {} as WorkoutProgram['settings'],
  createdAt: 1,
  updatedAt: 1,
  protocol: {
    kind: 'five-three-one' as const,
    configuredAt: 1,
    trainingMaxKg: { squat: 100, 'bench-press': 80, deadlift: 120, 'overhead-press': 50 },
  },
} satisfies WorkoutProgram;

describe('Strength Cycle 공개 표시명', () => {
  it('기존 공식 5/3/1 프로그램만 새 자체 명칭으로 보정한다', () => {
    expect(refreshStrengthCyclePresentation(legacyProgram).name).toBe(STRENGTH_CYCLE_PROGRAM_NAME);
  });

  it('사용자가 이름을 바꾼 프로그램은 유지한다', () => {
    const customized = { ...legacyProgram, name: '내 4일 근력 루틴' };

    expect(refreshStrengthCyclePresentation(customized)).toBe(customized);
  });
});
