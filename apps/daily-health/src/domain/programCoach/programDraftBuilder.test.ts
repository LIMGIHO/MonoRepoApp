import { describe, expect, it } from 'vitest';
import { buildCoachProgramDraft } from './programDraftBuilder';

describe('AI 프로그램 초안 생성', () => {
  it('StrongLifts 5x5를 세트별 목표와 이미지 키가 있는 앱 프로그램 JSON으로 만든다', () => {
    const draft = buildCoachProgramDraft('stronglifts-5x5-v1', 100);

    expect(draft).toMatchObject({
      name: 'StrongLifts 5x5',
      splitCount: 2,
      origin: 'ai',
      aiMetadata: {
        templateId: 'stronglifts-5x5-v1',
        templateVersion: 1,
        appliedAt: 100,
      },
    });
    expect(draft.days[0].exercises[0]).toMatchObject({
      presetId: 'squat',
      sets: 5,
      reps: 5,
      setTargets: [5, 5, 5, 5, 5],
      setWeights: [0, 0, 0, 0, 0],
      imageKey: 'squat',
    });
    expect(draft.days[1].exercises.find((exercise) => exercise.presetId === 'deadlift')).toMatchObject({
      sets: 1,
      setTargets: [5],
      setWeights: [0],
      imageKey: 'deadlift',
    });
  });
});
