import { describe, expect, it } from 'vitest';

import type { CoachContext } from './coachContext';

type CoachRequestModule = {
  prepareCoachRequest?: (input: {
    historySharingEnabled: boolean;
    context: CoachContext;
    userMessage: string;
  }) => { kind: string; prompt?: string };
};

const context: CoachContext = {
  program: {
    name: 'StrongLifts 5x5',
    splitCount: 1,
    days: [{
      title: 'A',
      exercises: [{
        presetId: 'bench-press',
        name: '벤치 프레스',
        sets: 5,
        reps: 5,
        setTargets: [5, 5, 5, 5, 5],
        setWeights: [80, 80, 80, 80, 80],
        restSeconds: 180,
        autoIncrementKg: 2.5,
        metricType: 'weight',
      }],
    }],
  },
  trainingProfile: {
    equipment: ['barbell'],
    goal: 'strength',
    sessionsPerWeek: 3,
    sessionMinutes: 70,
    experience: 'intermediate',
    excludedPresetIds: [],
  },
  recentSessions: [{
    id: 'session-1',
    date: '2026-07-28',
    dayTitle: 'A',
    status: 'completed',
    perceivedIntensity: 'hard',
    exercises: [{
      programExerciseId: 'exercise-1',
      name: '벤치 프레스',
      metricType: 'weight',
      sets: [{ targetReps: 5, targetWeightKg: 80, actualReps: 4, actualWeightKg: 80, status: 'failed' }],
    }],
  }],
  conversation: [{ role: 'user', text: '지난번 벤치가 어려웠어' }],
};

describe('AI 코치 요청 준비', () => {
  it('기록 공유 동의 없이는 모델 프롬프트를 만들지 않는다', async () => {
    const modulePath = './coachRequest';
    const requestModule = await import(modulePath).catch(() => ({})) as CoachRequestModule;

    expect(requestModule.prepareCoachRequest).toBeTypeOf('function');
    if (!requestModule.prepareCoachRequest) return;

    expect(requestModule.prepareCoachRequest({
      historySharingEnabled: false,
      context,
      userMessage: '벤치를 더 근력 위주로 바꾸고 싶어',
    })).toEqual({ kind: 'needs-history-sharing' });
  });

  it('동의된 기록과 대화 맥락만 포함한 프롬프트를 만든다', async () => {
    const modulePath = './coachRequest';
    const requestModule = await import(modulePath).catch(() => ({})) as CoachRequestModule;

    expect(requestModule.prepareCoachRequest).toBeTypeOf('function');
    if (!requestModule.prepareCoachRequest) return;

    const request = requestModule.prepareCoachRequest({
      historySharingEnabled: true,
      context,
      userMessage: '벤치를 더 근력 위주로 바꾸고 싶어',
    });

    expect(request.kind).toBe('ready');
    expect(request.prompt).toContain('최근 수행 기록');
    expect(request.prompt).toContain('bench-press');
    expect(request.prompt).toContain('지난번 벤치가 어려웠어');
    expect(request.prompt).toContain('근거 없이 수행 기록을 지어내지');
  });
});
