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

  it('상하체 근비대 프로그램을 주 4회 분할로 만든다', () => {
    const draft = buildCoachProgramDraft('upper-lower-hypertrophy-v1', 100);

    expect(draft).toMatchObject({
      name: '상하체 근비대 4일',
      splitCount: 4,
      origin: 'ai',
    });
    expect(draft.days.map((day) => day.title)).toEqual(['상체 A', '하체 A', '상체 B', '하체 B']);
    expect(draft.days[0].exercises.map((exercise) => exercise.presetId)).toContain('dumbbell-bench');
    expect(draft.days[1].exercises.map((exercise) => exercise.presetId)).toContain('romanian-deadlift');
    expect(draft.days[1].exercises.find((exercise) => exercise.presetId === 'plank')?.metricType).toBe('time');
    expect(draft.days.flatMap((day) => day.exercises).every((exercise) => exercise.imageKey)).toBe(true);
  });

  it('PPL 근비대 프로그램을 3일 분할로 만든다', () => {
    const draft = buildCoachProgramDraft('ppl-hypertrophy-v1', 100);

    expect(draft.name).toBe('PPL 근비대 3일');
    expect(draft.days.map((day) => day.title)).toEqual(['푸시', '풀', '하체']);
    expect(draft.days[0].exercises.map((exercise) => exercise.presetId)).toContain('bench-press');
    expect(draft.days[1].exercises.map((exercise) => exercise.presetId)).toContain('lat-pulldown');
  });

  it('5/3/1 근력 프로그램을 스쿼트·벤치·데드리프트·프레스 분할로 만든다', () => {
    const draft = buildCoachProgramDraft('five-three-one-strength-v1', 100);

    expect(draft.name).toBe('Strength Cycle 4주 · 첫 세트 보충 5×5');
    expect(draft.days.map((day) => day.title)).toEqual(['오버헤드 프레스', '데드리프트', '벤치 프레스', '스쿼트']);
    expect(draft.protocol).toEqual({
      kind: 'five-three-one',
      configuredAt: 100,
      trainingMaxKg: {
        squat: 0,
        'bench-press': 0,
        deadlift: 0,
        'overhead-press': 0,
      },
    });
    expect(draft.days[0].exercises[0]).toMatchObject({
      presetId: 'overhead-press',
      setTargets: [5, 5, 5],
      setWeights: [0, 0, 0],
    });
  });

  it('5/3/1의 모든 운동에 표시 가능한 운동 이미지를 연결한다', () => {
    const draft = buildCoachProgramDraft('five-three-one-strength-v1', 100);

    expect(
      draft.days.flatMap((day) => day.exercises).map((exercise) => [exercise.presetId, exercise.imageKey])
    ).toEqual([
      ['overhead-press', 'overhead-press'],
      ['pull-up', 'pull-up'],
      ['shoulder-lateral-raise', 'side-lateral-raise'],
      ['deadlift', 'deadlift'],
      ['front-squat', 'squat'],
      ['leg-raise', 'hanging-leg-raise'],
      ['bench-press', 'bench-press'],
      ['dumbbell-bench', 'dumbbell-bench-press'],
      ['barbell-row', 'barbell-row'],
      ['squat', 'squat'],
      ['romanian-deadlift', 'romanian-deadlift'],
      ['plank', 'plank'],
    ]);
  });
});
