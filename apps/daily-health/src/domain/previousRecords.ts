import type { WorkoutSessionLog, WorkoutSetLog, WorkoutSetLogStatus } from './entities/workoutLog';

export type PreviousSetRecord = {
  setNumber: number;
  weightKg: number;
  reps: number;
  status: WorkoutSetLogStatus;
};

const PERFORMED_STATUSES: WorkoutSetLogStatus[] = ['completed', 'failed'];

export type PreviousSetVisualState = 'completed' | 'failed' | 'skipped' | 'pending';

export const getPreviousSetVisualState = (set: WorkoutSetLog): PreviousSetVisualState => {
  if (set.status === 'skipped') {
    return 'skipped';
  }
  if (set.status === 'failed' || (set.status === 'completed' && set.actualReps < set.targetReps)) {
    return 'failed';
  }
  if (set.status === 'completed') {
    return 'completed';
  }
  return 'pending';
};

/**
 * 직전 세션에서 같은 운동의 세트별 실제 기록을 찾는다.
 *
 * 세션마다 새로 만들어지는 인스턴스 id 대신 programExerciseId로 매칭해야 세션을 넘나들며
 * 같은 운동을 이어볼 수 있다. 실제로 수행한 세트(완료/실패)만 남긴다.
 */
export const findPreviousExerciseRecords = (
  previousSession: WorkoutSessionLog | null | undefined,
  programExerciseId: string
): PreviousSetRecord[] => {
  if (!previousSession) {
    return [];
  }

  const exercise = previousSession.exerciseLogs.find(
    (item) => item.programExerciseId === programExerciseId
  );
  if (!exercise) {
    return [];
  }

  return exercise.setLogs
    .filter((set) => PERFORMED_STATUSES.includes(set.status))
    .map((set) => ({
      setNumber: set.setNumber,
      weightKg: set.actualWeightKg,
      reps: set.actualReps,
      status: set.status,
    }))
    .sort((left, right) => left.setNumber - right.setNumber);
};
