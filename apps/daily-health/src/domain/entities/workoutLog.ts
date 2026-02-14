import type { ExerciseMetricType, ExerciseReference } from './program';

export type WorkoutSetLogStatus = 'pending' | 'completed' | 'failed' | 'skipped';

export type PerceivedIntensity = 'easy' | 'normal' | 'hard' | 'extreme';

export type WorkoutSetLog = {
  id: string;
  setNumber: number;
  targetReps: number;
  targetWeightKg: number;
  actualReps: number;
  actualWeightKg: number;
  status: WorkoutSetLogStatus;
  note?: string | null;
};

export type WorkoutExerciseLog = {
  id: string;
  programExerciseId: string;
  name: string;
  notes?: string | null;
  offlineNotes?: string | null;
  referenceResources?: ExerciseReference[];
  restSeconds: number;
  weightIncrementKg?: number | null;
  repsIncrement?: number | null;
  timeIncrementSeconds?: number | null;
  imageKey?: string | null;
  metricType: ExerciseMetricType;
  setLogs: WorkoutSetLog[];
  progression?: {
    weightDelta?: number;
    repsDelta?: number;
    timeDelta?: number;
    applied?: boolean;
  };
};

export type WorkoutSessionStatus = 'in-progress' | 'completed' | 'aborted';

export type WorkoutSessionStats = {
  totalVolumeKg: number;
  totalSets: number;
  completedSets: number;
  failedSets: number;
  durationSeconds: number;
};

export type WearableMetrics = {
  averageHeartRate?: number | null;
  maxHeartRate?: number | null;
  calories?: number | null;
};

export type WorkoutSessionLog = {
  id: string;
  programId: string;
  programName: string;
  dayId: string;
  dayTitle: string;
  date: string; // YYYY-MM-DD
  startedAt: number;
  endedAt?: number | null;
  status: WorkoutSessionStatus;
  notes?: string | null;
  exerciseLogs: WorkoutExerciseLog[];
  stats: WorkoutSessionStats;
  wearableMetrics?: WearableMetrics;
  perceivedIntensity?: PerceivedIntensity | null;
};
