import { getCoachExerciseCatalog } from '../constants/coachExerciseCatalog';
import { STRONGLIFTS_FIVE_BY_FIVE_NOTES } from '../constants/strongLiftsFiveByFive';
import type { ExerciseMetricType, ProgramDay, ProgramDraft, ProgramExercise } from '../entities/program';
import { STRENGTH_CYCLE_PROGRAM_NAME } from '../programTemplates/strengthCycle';
import type { ProgramTemplateId } from './templateSelection';

const exercise = (
  presetId: string,
  sets: number,
  reps: number,
  restSeconds: number,
  metricType: ExerciseMetricType = 'weight'
): ProgramExercise => {
  const definition = getCoachExerciseCatalog().find((item) => item.presetId === presetId);
  if (!definition) {
    throw new Error(`AI 카탈로그에 없는 운동입니다: ${presetId}`);
  }

  return {
    id: `coach-${presetId}`,
    presetId,
    name: definition.name,
    sets,
    reps,
    setTargets: Array.from({ length: sets }, () => reps),
    setWeights: Array.from({ length: sets }, () => 0),
    weightKg: 0,
    restSeconds,
    imageKey: definition.imageKey,
    notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES[presetId] ?? null,
    offlineNotes: null,
    referenceResources: [],
    autoIncrementKg: presetId === 'deadlift' ? 5 : 2.5,
    metricType,
  };
};

const day = (id: string, title: string, exercises: ProgramExercise[]): ProgramDay => ({
  id,
  title,
  order: 0,
  exercises,
});

const buildStrongLifts = (): Pick<ProgramDraft, 'name' | 'splitCount' | 'days'> => ({
  name: 'StrongLifts 5x5',
  splitCount: 2,
  days: [
    day('coach-5x5-a', 'Workout A', [
      exercise('squat', 5, 5, 180),
      exercise('bench-press', 5, 5, 180),
      exercise('barbell-row', 5, 5, 180),
    ]),
    day('coach-5x5-b', 'Workout B', [
      exercise('squat', 5, 5, 180),
      exercise('overhead-press', 5, 5, 180),
      exercise('deadlift', 1, 5, 180),
    ]),
  ],
});

const buildUpperLowerHypertrophy = (): Pick<ProgramDraft, 'name' | 'splitCount' | 'days'> => ({
  name: '상하체 근비대 4일',
  splitCount: 4,
  days: [
    day('coach-upper-a', '상체 A', [
      exercise('dumbbell-bench', 3, 8, 120),
      exercise('barbell-row', 3, 8, 120),
      exercise('overhead-press', 3, 10, 90),
      exercise('shoulder-lateral-raise', 3, 12, 60),
      exercise('tricep-pushdown', 3, 12, 60),
      exercise('bicep-curl', 3, 12, 60),
    ]),
    day('coach-lower-a', '하체 A', [
      exercise('squat', 4, 8, 150),
      exercise('romanian-deadlift', 3, 10, 120),
      exercise('hip-thrust', 3, 10, 90),
      exercise('plank', 3, 45, 60, 'time'),
    ]),
    day('coach-upper-b', '상체 B', [
      exercise('bench-press', 3, 10, 120),
      exercise('pull-up', 3, 8, 120),
      exercise('incline-bench', 3, 10, 90),
      exercise('shoulder-lateral-raise', 3, 15, 60),
      exercise('tricep-pushdown', 3, 12, 60),
      exercise('bicep-curl', 3, 12, 60),
    ]),
    day('coach-lower-b', '하체 B', [
      exercise('deadlift', 3, 6, 150),
      exercise('front-squat', 3, 10, 120),
      exercise('hip-thrust', 3, 12, 90),
      exercise('leg-raise', 3, 12, 60),
    ]),
  ],
});

const buildPplHypertrophy = (): Pick<ProgramDraft, 'name' | 'splitCount' | 'days'> => ({
  name: 'PPL 근비대 3일',
  splitCount: 3,
  days: [
    day('coach-push', '푸시', [
      exercise('bench-press', 4, 8, 120),
      exercise('incline-bench', 3, 10, 90),
      exercise('overhead-press', 3, 10, 90),
      exercise('shoulder-lateral-raise', 3, 15, 60),
      exercise('tricep-pushdown', 3, 12, 60),
    ]),
    day('coach-pull', '풀', [
      exercise('barbell-row', 4, 8, 120),
      exercise('lat-pulldown', 3, 10, 90),
      exercise('pull-up', 3, 8, 90),
      exercise('romanian-deadlift', 3, 10, 120),
      exercise('bicep-curl', 3, 12, 60),
    ]),
    day('coach-legs', '하체', [
      exercise('squat', 4, 8, 150),
      exercise('hip-thrust', 3, 10, 90),
      exercise('front-squat', 3, 10, 120),
      exercise('leg-raise', 3, 12, 60),
    ]),
  ],
});

const buildFiveThreeOne = (configuredAt: number): Pick<ProgramDraft, 'name' | 'splitCount' | 'days' | 'protocol'> => ({
  name: STRENGTH_CYCLE_PROGRAM_NAME,
  splitCount: 4,
  days: [
    day('coach-531-press', '오버헤드 프레스', [exercise('overhead-press', 3, 5, 180), exercise('pull-up', 3, 8, 90), exercise('shoulder-lateral-raise', 3, 15, 60)]),
    day('coach-531-deadlift', '데드리프트', [exercise('deadlift', 3, 5, 180), exercise('front-squat', 3, 8, 120), exercise('leg-raise', 3, 12, 60)]),
    day('coach-531-bench', '벤치 프레스', [exercise('bench-press', 3, 5, 180), exercise('dumbbell-bench', 3, 10, 90), exercise('barbell-row', 3, 10, 90)]),
    day('coach-531-squat', '스쿼트', [exercise('squat', 3, 5, 180), exercise('romanian-deadlift', 3, 8, 120), exercise('plank', 3, 45, 60, 'time')]),
  ],
  protocol: {
    kind: 'five-three-one',
    configuredAt,
    trainingMaxKg: {
      squat: 0,
      'bench-press': 0,
      deadlift: 0,
      'overhead-press': 0,
    },
  },
});

export const buildCoachProgramDraft = (templateId: ProgramTemplateId, appliedAt: number): ProgramDraft => {
  const template = templateId === 'stronglifts-5x5-v1'
    ? buildStrongLifts()
    : templateId === 'upper-lower-hypertrophy-v1'
      ? buildUpperLowerHypertrophy()
      : templateId === 'ppl-hypertrophy-v1'
        ? buildPplHypertrophy()
        : templateId === 'five-three-one-strength-v1'
          ? buildFiveThreeOne(appliedAt)
      : null;

  if (!template) {
    throw new Error(`아직 생성할 수 없는 템플릿입니다: ${templateId}`);
  }

  return {
    ...template,
    origin: 'ai',
    aiMetadata: {
      templateId,
      templateVersion: 1,
      appliedAt,
      changes: [],
    },
  };
};
