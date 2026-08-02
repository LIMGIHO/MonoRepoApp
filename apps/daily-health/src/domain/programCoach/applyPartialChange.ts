import type { WorkoutProgram } from '../entities/program';

export type PartialExerciseChange = {
  presetId: string;
  sets: number;
  reps: number;
  /** 생략하면 기존 휴식 시간을 유지한다. */
  restSeconds?: number;
  /** 생략하면 기존 증량 단위를 유지한다. */
  autoIncrementKg?: number;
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
        restSeconds: change.restSeconds ?? exercise.restSeconds,
        autoIncrementKg: change.autoIncrementKg ?? exercise.autoIncrementKg,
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
