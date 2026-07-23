import { describe, expect, it } from 'vitest';

import { createEmptyTrainingProfile, isTrainingProfileComplete } from './trainingProfile';

describe('TrainingProfile', () => {
  it('민감 건강 정보 없이 빈 프로필을 만든다', () => {
    expect(createEmptyTrainingProfile()).toEqual({
      equipment: [],
      goal: null,
      sessionsPerWeek: null,
      sessionMinutes: null,
      experience: null,
      excludedPresetIds: [],
    });
  });

  it('장비, 목표, 빈도, 시간을 모두 받아야 완료로 판단한다', () => {
    expect(
      isTrainingProfileComplete({
        equipment: ['barbell'],
        goal: 'hypertrophy',
        sessionsPerWeek: 4,
        sessionMinutes: 70,
        experience: 'intermediate',
        excludedPresetIds: [],
      })
    ).toBe(true);
  });

  it('필수 조건이 하나라도 없으면 미완료로 판단한다', () => {
    expect(
      isTrainingProfileComplete({
        equipment: ['barbell'],
        goal: 'hypertrophy',
        sessionsPerWeek: null,
        sessionMinutes: 70,
        experience: 'intermediate',
        excludedPresetIds: [],
      })
    ).toBe(false);
  });
});
