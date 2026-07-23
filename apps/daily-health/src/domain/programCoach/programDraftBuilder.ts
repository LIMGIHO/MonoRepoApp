import { getCoachExerciseCatalog } from '../constants/coachExerciseCatalog';
import { STRONGLIFTS_FIVE_BY_FIVE_NOTES } from '../constants/strongLiftsFiveByFive';
import type { ProgramDay, ProgramDraft, ProgramExercise } from '../entities/program';
import type { ProgramTemplateId } from './templateSelection';

const exercise = (presetId: string, sets: number, reps: number, restSeconds: number): ProgramExercise => {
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
    metricType: 'weight',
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

export const buildCoachProgramDraft = (templateId: ProgramTemplateId, appliedAt: number): ProgramDraft => {
  if (templateId !== 'stronglifts-5x5-v1') {
    throw new Error(`아직 생성할 수 없는 템플릿입니다: ${templateId}`);
  }

  return {
    ...buildStrongLifts(),
    origin: 'ai',
    aiMetadata: {
      templateId,
      templateVersion: 1,
      appliedAt,
      changes: [],
    },
  };
};
