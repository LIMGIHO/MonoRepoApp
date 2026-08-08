import type { ProgramDay, StrongLiftsFiveByFiveLift, WorkoutProgram } from '../entities/program';
import type { WorkoutExerciseLog, WorkoutSessionLog } from '../entities/workoutLog';

export type StrongLiftsExercisePrescription = {
  weightKg: number;
  restSeconds: number;
  consecutiveFailures: number;
  isDeload: boolean;
};

export type StrongLiftsFiveByFivePlan = {
  prescriptions: Record<string, StrongLiftsExercisePrescription>;
};

const PROGRAM_NAMES = new Set(['StrongLifts 5x5', '5x5 베이식 프로그램']);
const LIFTS: StrongLiftsFiveByFiveLift[] = ['squat', 'bench-press', 'barbell-row', 'overhead-press', 'deadlift'];

export type StrongLiftsSourceLift = 'squat' | 'bench-press' | 'deadlift';

const ONE_REP_MAX_RATIOS: Record<StrongLiftsSourceLift, Record<StrongLiftsFiveByFiveLift, number>> = {
  squat: { squat: 1, 'bench-press': 0.75, 'barbell-row': 0.6, 'overhead-press': 0.45, deadlift: 1.2 },
  'bench-press': { squat: 1.35, 'bench-press': 1, 'barbell-row': 0.8, 'overhead-press': 0.6, deadlift: 1.6 },
  deadlift: { squat: 0.83, 'bench-press': 0.63, 'barbell-row': 0.5, 'overhead-press': 0.38, deadlift: 1 },
};

export const isStrongLiftsFiveByFiveProgram = (program: WorkoutProgram | undefined): boolean =>
  Boolean(program && (program.isDefault || PROGRAM_NAMES.has(program.name)) && PROGRAM_NAMES.has(program.name));

export const requiresStrongLiftsStartingWeights = (program: WorkoutProgram | undefined): boolean => {
  if (!isStrongLiftsFiveByFiveProgram(program)) return false;
  const startingWeights = program?.protocol?.kind === 'stronglifts-5x5'
    ? program.protocol.startingWeightsKg
    : null;
  return !startingWeights || LIFTS.some((lift) => !Number.isFinite(startingWeights[lift]) || startingWeights[lift] <= 0);
};

/** StrongLifts 권장 시작 강도(약 10RM)를 1RM의 75%로 보수적으로 환산한다. */
export const estimateStrongLiftsStartingWeight = (oneRepMaxKg: number): number =>
  Math.max(0, Math.round(oneRepMaxKg * 0.75 * 2) / 2);

export const estimateStrongLiftsStartingWeights = (
  oneRepMaxKg: Record<StrongLiftsFiveByFiveLift, number>,
): Record<StrongLiftsFiveByFiveLift, number> =>
  Object.fromEntries(LIFTS.map((lift) => [lift, estimateStrongLiftsStartingWeight(oneRepMaxKg[lift])])) as Record<
    StrongLiftsFiveByFiveLift,
    number
  >;

export const estimateStrongLiftsStartingWeightsFromOneRepMax = (input: {
  sourceLift: StrongLiftsSourceLift;
  oneRepMaxKg: number;
}): Record<StrongLiftsFiveByFiveLift, number> | null => {
  if (!Number.isFinite(input.oneRepMaxKg) || input.oneRepMaxKg <= 0) return null;
  return Object.fromEntries(
    LIFTS.map((lift) => [lift, estimateStrongLiftsStartingWeight(input.oneRepMaxKg * ONE_REP_MAX_RATIOS[input.sourceLift][lift])]),
  ) as Record<StrongLiftsFiveByFiveLift, number>;
};

export const applyStrongLiftsStartingWeightsToProgram = (
  program: WorkoutProgram,
  startingWeightsKg: Record<StrongLiftsFiveByFiveLift, number>,
): WorkoutProgram => ({
  ...program,
  days: program.days.map((day) => ({
    ...day,
    exercises: day.exercises.map((exercise) => {
      const startingWeight = exercise.presetId && LIFTS.includes(exercise.presetId as StrongLiftsFiveByFiveLift)
        ? startingWeightsKg[exercise.presetId as StrongLiftsFiveByFiveLift]
        : undefined;
      return startingWeight && startingWeight > 0
        ? {
            ...exercise,
            weightKg: startingWeight,
            setWeights: Array.from({ length: exercise.sets }, () => startingWeight),
          }
        : exercise;
    }),
  })),
  protocol: {
    kind: 'stronglifts-5x5',
    startingWeightsKg,
    configuredAt: Date.now(),
  },
});

const isSuccessful = (exercise: WorkoutExerciseLog): boolean =>
  exercise.setLogs.every((set) => set.status === 'completed' && set.actualReps >= set.targetReps);

const roundToIncrement = (weightKg: number, incrementKg: number): number =>
  Math.max(incrementKg, Math.round(weightKg / incrementKg) * incrementKg);

export const buildStrongLiftsFiveByFivePlan = (input: {
  program: WorkoutProgram;
  day: ProgramDay;
  sessions: WorkoutSessionLog[];
}): StrongLiftsFiveByFivePlan | null => {
  if (!isStrongLiftsFiveByFiveProgram(input.program)) return null;
  const prescriptions: Record<string, StrongLiftsExercisePrescription> = {};
  const incrementStep = Math.max(0.5, (input.program.settings?.equipment?.minPlateWeight ?? 0.5) * 2);

  input.day.exercises.forEach((exercise) => {
    if (!exercise.presetId || (exercise.metricType ?? 'weight') !== 'weight') return;
    const history = input.sessions
      .filter((session) => session.programId === input.program.id && session.status === 'completed')
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))
      .map((session) => session.exerciseLogs.find((log) => log.presetId === exercise.presetId))
      .filter((log): log is WorkoutExerciseLog => Boolean(log));
    const latest = history[0];
    const configuredStartingWeight = input.program.protocol?.kind === 'stronglifts-5x5' && exercise.presetId
      ? input.program.protocol.startingWeightsKg[exercise.presetId as StrongLiftsFiveByFiveLift]
      : undefined;
    const latestWeight = latest?.setLogs[0]?.actualWeightKg ?? configuredStartingWeight ?? exercise.weightKg;
    let failures = 0;
    for (const log of history) {
      if (log.setLogs[0]?.actualWeightKg !== latestWeight || isSuccessful(log)) break;
      failures += 1;
      if (failures === 3) break;
    }
    const isDeload = failures >= 3;
    const weightKg = isDeload
      ? roundToIncrement(latestWeight * 0.9, incrementStep)
      : !latest || !isSuccessful(latest)
        ? latestWeight
        : latestWeight + (exercise.autoIncrementKg ?? 0);
    prescriptions[exercise.id] = {
      weightKg,
      restSeconds: 180,
      consecutiveFailures: failures,
      isDeload,
    };
  });
  return { prescriptions };
};

export const applyStrongLiftsFiveByFivePlanToDay = (day: ProgramDay, plan: StrongLiftsFiveByFivePlan): ProgramDay => ({
  ...day,
  exercises: day.exercises.map((exercise) => {
    const prescription = plan.prescriptions[exercise.id];
    return prescription
      ? { ...exercise, weightKg: prescription.weightKg, setWeights: Array.from({ length: exercise.sets }, () => prescription.weightKg), restSeconds: prescription.restSeconds }
      : exercise;
  }),
});
