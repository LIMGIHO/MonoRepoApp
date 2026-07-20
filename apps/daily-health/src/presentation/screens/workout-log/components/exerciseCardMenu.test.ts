import { describe, expect, it } from 'vitest';

import { getExerciseCardMenuActions } from './exerciseCardMenu';

describe('exercise card menu', () => {
  it('shows the progression action with the next applicable label', () => {
    expect(
      getExerciseCardMenuActions({
        hasProgression: true,
        progressionApplied: false,
        canRemove: true,
      })
    ).toContainEqual({ id: 'progression', label: '증량 적용' });

    expect(
      getExerciseCardMenuActions({
        hasProgression: true,
        progressionApplied: true,
        canRemove: true,
      })
    ).toContainEqual({ id: 'progression', label: '증량 취소' });
  });

  it('keeps exercise description available and hides deletion for completed sessions', () => {
    expect(
      getExerciseCardMenuActions({
        hasProgression: false,
        progressionApplied: false,
        canRemove: false,
      })
    ).toEqual([{ id: 'description', label: '운동 설명' }]);
  });
});
