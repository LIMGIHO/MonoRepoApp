import { describe, expect, it } from 'vitest';

import { refreshStrongLiftsFiveByFiveNotes } from './strongLiftsFiveByFive';
import type { WorkoutProgram } from '../entities/program';

const program = (notes: string): WorkoutProgram => ({
  id: 'program-1',
  name: 'StrongLifts 5x5',
  splitCount: 2,
  settings: {} as WorkoutProgram['settings'],
  isDefault: true,
  createdAt: 1,
  updatedAt: 1,
  days: [
    {
      id: 'day-1',
      title: 'Workout A',
      order: 0,
      exercises: [
        {
          id: 'exercise-1',
          presetId: 'squat',
          name: '바벨 스쿼트',
          sets: 5,
          reps: 5,
          setTargets: [5, 5, 5, 5, 5],
          setWeights: [20, 20, 20, 20, 20],
          restSeconds: 180,
          weightKg: 20,
          notes,
          referenceResources: [],
          autoIncrementKg: 2.5,
          metricType: 'weight',
        },
      ],
    },
  ],
});

describe('StrongLifts 5x5 notes', () => {
  it('upgrades the previous default note with the researched squat guidance', () => {
    const refreshed = refreshStrongLiftsFiveByFiveNotes(program('스쿼트 5x5. 세션마다 2.5kg 증량.'));

    expect(refreshed.days[0].exercises[0].notes).toContain('무릎은 발끝 방향으로');
    expect(refreshed.days[0].exercises[0].notes).toContain('다음 세션 +2.5kg');
  });

  it('preserves a note edited by the user', () => {
    const original = program('무릎 통증이 있어 박스 스쿼트로 대체');
    const refreshed = refreshStrongLiftsFiveByFiveNotes(original);

    expect(refreshed).toBe(original);
  });
});
