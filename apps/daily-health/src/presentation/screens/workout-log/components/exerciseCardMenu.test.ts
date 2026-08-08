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

  it('5/3/1 보조운동은 TM 연동 상태를 설정 또는 해제로 표시한다', () => {
    expect(
      getExerciseCardMenuActions({
        hasProgression: true,
        progressionApplied: false,
        progressionMode: 'tm',
        canRemove: true,
      })
    ).toContainEqual({ id: 'progression', label: '증량 해제' });

    expect(
      getExerciseCardMenuActions({
        hasProgression: true,
        progressionApplied: false,
        progressionMode: 'hold',
        canRemove: true,
      })
    ).toContainEqual({ id: 'progression', label: '증량 설정' });
  });

  it('does not expose exercise description and hides deletion for completed sessions', () => {
    expect(
      getExerciseCardMenuActions({
        hasProgression: false,
        progressionApplied: false,
        canRemove: false,
      })
    ).toEqual([]);
  });
});
