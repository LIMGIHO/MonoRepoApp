import { describe, expect, it } from 'vitest';
import { createEmptyProfile, hydrateBodyProfile } from './profile';

describe('hydrateBodyProfile', () => {
  it('AI 코치 기록 공유는 명시적으로 동의하기 전까지 꺼져 있다', () => {
    expect(createEmptyProfile().aiCoachHistorySharingEnabled).toBe(false);

    const legacyProfile = hydrateBodyProfile({
      id: 'legacy-profile',
      heightCm: null,
      weightKg: null,
      bodyFatPercent: null,
      restingHeartRate: null,
      updatedAt: 1,
    });

    expect(legacyProfile.aiCoachHistorySharingEnabled).toBe(false);
  });

  it('기존에 저장된 프로필에 학습 프로필 기본값을 채운다', () => {
    const profile = hydrateBodyProfile({
      id: 'legacy-profile',
      heightCm: 175,
      weightKg: 75,
      bodyFatPercent: null,
      restingHeartRate: null,
      updatedAt: 1,
    });

    expect(profile.trainingProfile).toEqual({
      equipment: [],
      goal: null,
      sessionsPerWeek: null,
      sessionMinutes: null,
      experience: null,
      excludedPresetIds: [],
    });
  });

  it('저장된 학습 프로필은 유지한다', () => {
    const profile = hydrateBodyProfile({
      id: 'profile',
      heightCm: null,
      weightKg: null,
      bodyFatPercent: null,
      restingHeartRate: null,
      updatedAt: 1,
      trainingProfile: {
        equipment: ['barbell'],
        goal: 'strength',
        sessionsPerWeek: 3,
        sessionMinutes: 60,
        experience: 'intermediate',
        excludedPresetIds: ['burpees'],
      },
    });

    expect(profile.trainingProfile.goal).toBe('strength');
    expect(profile.trainingProfile.excludedPresetIds).toEqual(['burpees']);
  });
});
