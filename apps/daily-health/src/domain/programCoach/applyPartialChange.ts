import type { WorkoutProgram } from '../entities/program';

export type PartialExerciseChange = {
  presetId: string;
  sets: number;
  reps: number;
  restSeconds: number;
  autoIncrementKg: number;
  summary: string;
};

export const applyPartialChange = (program: WorkoutProgram, change: PartialExerciseChange): WorkoutProgram => {
  let changed = false;
  const days = program.days.map((day) => ({
    ...day,
    exercises: day.exercises.map((exercise) => {
      if (exercise.presetId !== change.presetId) return exercise;
      changed = true;
      const baseWeight = exercise.setWeights?.[0] ?? 0;
      return {
        ...exercise,
        sets: change.sets,
        reps: change.reps,
        setTargets: Array.from({ length: change.sets }, () => change.reps),
        setWeights: Array.from({ length: change.sets }, (_, index) => exercise.setWeights?.[index] ?? baseWeight),
        restSeconds: change.restSeconds,
        autoIncrementKg: change.autoIncrementKg,
      };
    }),
  }));
  if (!changed) throw new Error('현재 프로그램에서 변경할 운동을 찾지 못했습니다.');
  return {
    ...program,
    days,
    aiMetadata: {
      ...(program.aiMetadata ?? { templateId: 'manual-adjustment', templateVersion: 1, appliedAt: Date.now(), changes: [] }),
      changes: [...(program.aiMetadata?.changes ?? []), change.summary],
    },
  };
};
