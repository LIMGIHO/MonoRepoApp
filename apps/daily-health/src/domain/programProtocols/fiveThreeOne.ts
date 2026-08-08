import type {
  FiveThreeOneLift,
  FiveThreeOneAssistanceProgressionMode,
  FiveThreeOneSessionSnapshot,
  ProgramDay,
  ProgramEquipmentSettings,
  ProgramExercise,
  WorkoutProgram,
} from '../entities/program';
import type { WorkoutSessionLog } from '../entities/workoutLog';
import { calculatePlates } from '../../utils/plateCalculator';

type FiveThreeOneWeek = {
  targets: [number, number, number];
  percentages: [number, number, number];
  isDeload: boolean;
  isAmrapSet: [boolean, boolean, boolean];
};

const WEEKS: readonly FiveThreeOneWeek[] = [
  { targets: [5, 5, 5], percentages: [0.65, 0.75, 0.85], isDeload: false, isAmrapSet: [false, false, true] },
  { targets: [3, 3, 3], percentages: [0.7, 0.8, 0.9], isDeload: false, isAmrapSet: [false, false, true] },
  { targets: [5, 3, 1], percentages: [0.75, 0.85, 0.95], isDeload: false, isAmrapSet: [false, false, true] },
  { targets: [5, 5, 5], percentages: [0.4, 0.5, 0.6], isDeload: true, isAmrapSet: [false, false, false] },
];

export type FiveThreeOneSessionPlan = {
  mainExerciseId: string;
  mainLift: FiveThreeOneLift;
  cycle: number;
  week: 1 | 2 | 3 | 4;
  isDeload: boolean;
  mainSetTargets: [number, number, number];
  mainSetWeights: [number, number, number];
  isAmrapSet: [boolean, boolean, boolean];
  fsl: ProgramExercise | null;
  assistancePrescriptions: Record<string, {
    weightKg: number;
    autoIncrementKg: number;
    autoIncrementSeconds?: number;
    metricType?: ProgramExercise['metricType'];
  }>;
  snapshot: FiveThreeOneSessionSnapshot;
};

export const isFiveThreeOneProtocolManagedExercise = (
  plan: FiveThreeOneSessionPlan | null,
  exerciseId: string
): boolean => plan?.mainExerciseId === exerciseId || plan?.fsl?.id === exerciseId;

export const isFiveThreeOneMainLift = (value: string | undefined): value is FiveThreeOneLift =>
  value === 'squat' || value === 'bench-press' || value === 'deadlift' || value === 'overhead-press';

export type FiveThreeOneSourceLift = Exclude<FiveThreeOneLift, 'overhead-press'>;

const ONE_REP_MAX_RATIOS: Record<FiveThreeOneSourceLift, Record<FiveThreeOneLift, number>> = {
  squat: { squat: 1, 'bench-press': 0.75, deadlift: 1.2, 'overhead-press': 0.45 },
  'bench-press': { squat: 1.35, 'bench-press': 1, deadlift: 1.6, 'overhead-press': 0.6 },
  deadlift: { squat: 0.83, 'bench-press': 0.63, deadlift: 1, 'overhead-press': 0.38 },
};

export const estimateFiveThreeOneTrainingMaxes = (input: {
  sourceLift: FiveThreeOneSourceLift;
  oneRepMaxKg: number;
}): Record<FiveThreeOneLift, number> | null => {
  if (!Number.isFinite(input.oneRepMaxKg) || input.oneRepMaxKg <= 0) {
    return null;
  }
  return Object.fromEntries(
    Object.entries(ONE_REP_MAX_RATIOS[input.sourceLift]).map(([lift, ratio]) => [
      lift,
      Math.round((input.oneRepMaxKg * ratio * 0.9) / 2.5) * 2.5,
    ])
  ) as Record<FiveThreeOneLift, number>;
};

export const isFiveThreeOneProgram = (program: WorkoutProgram | undefined): boolean =>
  Boolean(
    program &&
      (program.protocol?.kind === 'five-three-one' ||
        program.aiMetadata?.templateId === 'five-three-one-strength-v1' ||
        /5\s*\/\s*3\s*\/\s*1/.test(program.name))
  );

export const requiresFiveThreeOneTrainingMax = (program: WorkoutProgram | undefined): boolean =>
  isFiveThreeOneProgram(program) &&
  (program?.protocol?.kind !== 'five-three-one' ||
    Object.values(program.protocol.trainingMaxKg).some((value) => !Number.isFinite(value) || value <= 0));

export const getFiveThreeOneSessionStatusLabel = (snapshot: FiveThreeOneSessionSnapshot): string =>
  `${snapshot.cycle}사이클 · ${snapshot.week}주차${snapshot.isDeload ? ' · 회복 주' : ''}`;

export const getFiveThreeOneMainLiftFailure = (input: {
  program: WorkoutProgram;
  session: WorkoutSessionLog;
}): { lift: FiveThreeOneLift; label: string } | null => {
  if (input.session.protocolSession?.kind !== 'five-three-one') {
    return null;
  }
  const day = input.program.days.find((candidate) => candidate.id === input.session.dayId);
  const mainExercise = day?.exercises.find((exercise) => isFiveThreeOneMainLift(exercise.presetId));
  if (!mainExercise || !isFiveThreeOneMainLift(mainExercise.presetId)) {
    return null;
  }
  const mainLog = input.session.exerciseLogs.find((exercise) => exercise.programExerciseId === mainExercise.id);
  if (!mainLog) {
    return null;
  }
  const hasMinimumRepFailure = mainLog.setLogs.some(
    (set) => set.status === 'failed' || set.status === 'skipped' || set.actualReps < set.targetReps
  );
  return hasMinimumRepFailure ? { lift: mainExercise.presetId, label: mainExercise.name } : null;
};

export const getFiveThreeOneAssistanceProgressionMode = (
  program: Pick<WorkoutProgram, 'protocol'>,
  exerciseId: string
): FiveThreeOneAssistanceProgressionMode =>
  program.protocol?.kind === 'five-three-one'
    ? program.protocol.assistanceProgressionByExerciseId?.[exerciseId] ?? 'tm'
    : 'hold';

export const setFiveThreeOneAssistanceProgressionMode = (
  program: WorkoutProgram,
  exerciseId: string,
  mode: FiveThreeOneAssistanceProgressionMode
): WorkoutProgram => {
  if (program.protocol?.kind !== 'five-three-one') {
    return program;
  }
  return {
    ...program,
    protocol: {
      ...program.protocol,
      assistanceProgressionByExerciseId: {
        ...program.protocol.assistanceProgressionByExerciseId,
        [exerciseId]: mode,
      },
    },
  };
};

export const reduceFiveThreeOneTrainingMax = (
  trainingMaxKg: Record<FiveThreeOneLift, number>,
  lift: FiveThreeOneLift
): Record<FiveThreeOneLift, number> => {
  const decrementKg = lift === 'squat' || lift === 'deadlift' ? 5 : 2.5;
  return {
    ...trainingMaxKg,
    [lift]: Math.max(decrementKg, Math.round((trainingMaxKg[lift] - decrementKg) * 10) / 10),
  };
};

const DEFAULT_BARBELL_WEIGHT_KG = 20;
const DEFAULT_AVAILABLE_PLATES_KG = [20, 10, 5, 2.5, 1.25];

const roundToLoadableBarbellWeight = (
  targetWeightKg: number,
  equipment?: Partial<ProgramEquipmentSettings>
): number => {
  const normalizedTarget = Math.max(0, targetWeightKg);
  if (normalizedTarget === 0) {
    return 0;
  }

  const barbellWeight = Number.isFinite(equipment?.barbellWeight) && (equipment?.barbellWeight ?? 0) >= 0
    ? (equipment?.barbellWeight as number)
    : DEFAULT_BARBELL_WEIGHT_KG;
  const availablePlates = equipment?.availablePlates?.filter((weight) => Number.isFinite(weight) && weight > 0);

  return calculatePlates(
    normalizedTarget,
    barbellWeight,
    availablePlates && availablePlates.length > 0 ? availablePlates : DEFAULT_AVAILABLE_PLATES_KG
  ).loadedWeight;
};

const ASSISTANCE_STARTING_LOADS: Partial<Record<string, { lift: FiveThreeOneLift; ratio: number; incrementKg: number; usesPairedPlates?: boolean }>> = {
  'shoulder-lateral-raise': { lift: 'overhead-press', ratio: 0.15, incrementKg: 1, usesPairedPlates: false },
  'front-squat': { lift: 'squat', ratio: 0.5, incrementKg: 2.5 },
  'dumbbell-bench': { lift: 'bench-press', ratio: 0.25, incrementKg: 2.5, usesPairedPlates: false },
  'barbell-row': { lift: 'bench-press', ratio: 0.5, incrementKg: 2.5 },
  'romanian-deadlift': { lift: 'deadlift', ratio: 0.5, incrementKg: 2.5 },
};

const hasConfiguredWeight = (exercise: ProgramExercise): boolean =>
  (Number.isFinite(exercise.weightKg) && (exercise.weightKg ?? 0) > 0) ||
  Boolean(exercise.setWeights?.some((weight) => Number.isFinite(weight) && weight > 0));

const ASSISTANCE_REP_PROGRESSION_PRESETS = new Set(['pull-up', 'leg-raise']);

const getFiveThreeOneAssistancePrescription = (input: {
  exercise: ProgramExercise;
  trainingMaxKg: Record<FiveThreeOneLift, number>;
  minPlateWeight?: number;
  equipment?: Partial<ProgramEquipmentSettings>;
}): { weightKg: number; autoIncrementKg: number; autoIncrementSeconds?: number; metricType?: ProgramExercise['metricType'] } | null => {
  if (isFiveThreeOneMainLift(input.exercise.presetId) || hasConfiguredWeight(input.exercise)) {
    return null;
  }
  if (input.exercise.presetId === 'plank') {
    return { weightKg: 0, autoIncrementKg: 0, autoIncrementSeconds: 5, metricType: 'time' };
  }
  if (input.exercise.presetId && ASSISTANCE_REP_PROGRESSION_PRESETS.has(input.exercise.presetId)) {
    return { weightKg: 0, autoIncrementKg: 1, metricType: 'reps' };
  }
  if (input.exercise.metricType === 'time') {
    return null;
  }
  const definition = input.exercise.presetId ? ASSISTANCE_STARTING_LOADS[input.exercise.presetId] : undefined;
  if (!definition) {
    return null;
  }
  const sourceTrainingMax = input.trainingMaxKg[definition.lift];
  if (!Number.isFinite(sourceTrainingMax) || sourceTrainingMax <= 0) {
    return null;
  }
  return {
    weightKg: definition.usesPairedPlates === false
      ? Math.max(0, Math.round((sourceTrainingMax * definition.ratio) / (input.minPlateWeight ?? 0.5)) * (input.minPlateWeight ?? 0.5))
      : roundToLoadableBarbellWeight(sourceTrainingMax * definition.ratio, input.equipment),
    autoIncrementKg: definition.incrementKg,
  };
};

export const applyFiveThreeOneAssistancePrescriptions = (program: WorkoutProgram): WorkoutProgram => {
  const protocol = program.protocol;
  if (protocol?.kind !== 'five-three-one') {
    return program;
  }
  return {
    ...program,
    days: program.days.map((day) => ({
      ...day,
      exercises: day.exercises.map((exercise) => {
        const prescription = getFiveThreeOneAssistancePrescription({
          exercise,
          trainingMaxKg: protocol.trainingMaxKg,
          minPlateWeight: program.settings?.equipment?.minPlateWeight,
          equipment: program.settings?.equipment,
        });
        return prescription
          ? {
              ...exercise,
              weightKg: prescription.weightKg,
              setWeights: Array.from({ length: exercise.sets }, () => prescription.weightKg),
              autoIncrementKg: prescription.autoIncrementKg,
              autoIncrementSeconds: prescription.autoIncrementSeconds ?? exercise.autoIncrementSeconds,
              metricType: prescription.metricType ?? exercise.metricType,
            }
          : exercise;
      }),
    })),
  };
};

const getMainLift = (day: ProgramDay): { exerciseId: string; lift: FiveThreeOneLift } | null => {
  const mainExercise = day.exercises.find((exercise) => isFiveThreeOneMainLift(exercise.presetId));
  if (!mainExercise || !isFiveThreeOneMainLift(mainExercise.presetId)) {
    return null;
  }
  return { exerciseId: mainExercise.id, lift: mainExercise.presetId };
};

const getCycleTrainingMax = (baseTrainingMaxKg: number, lift: FiveThreeOneLift, cycle: number): number => {
  const cycleIncreaseKg = lift === 'squat' || lift === 'deadlift' ? 5 : 2.5;
  return baseTrainingMaxKg + (cycle - 1) * cycleIncreaseKg;
};

const buildFslExercise = (input: {
  mainExercise: ProgramExercise;
  weightKg: number;
  isDeload: boolean;
}): ProgramExercise | null => {
  if (input.isDeload) {
    return null;
  }

  return {
    ...input.mainExercise,
    id: `${input.mainExercise.id}-fsl`,
    name: `${input.mainExercise.name} 첫 세트 보충 5×5`,
    sets: 5,
    reps: 5,
    setTargets: [5, 5, 5, 5, 5],
    setWeights: Array.from({ length: 5 }, () => input.weightKg),
    amrapSetIndexes: [false, false, false, false, false],
    weightKg: input.weightKg,
    autoIncrementKg: 0,
  };
};

export const getFiveThreeOneProgress = (input: {
  program: WorkoutProgram;
  sessions: WorkoutSessionLog[];
}): { cycle: number; week: 1 | 2 | 3 | 4; completedSessionsInCycle: number } | null => {
  const protocol = input.program.protocol;
  if (protocol?.kind !== 'five-three-one') {
    return null;
  }
  const completedSessions = input.sessions.filter(
    (session) =>
      session.programId === input.program.id &&
      session.status === 'completed' &&
      session.startedAt >= protocol.configuredAt &&
      session.protocolSession?.kind === 'five-three-one' &&
      !session.protocolSession.minimumRepFailure
  ).length;
  return {
    cycle: Math.floor(completedSessions / 16) + 1,
    week: (Math.floor(completedSessions / 4) % WEEKS.length + 1) as 1 | 2 | 3 | 4,
    completedSessionsInCycle: completedSessions % 16,
  };
};

export const buildFiveThreeOneSessionPlan = (input: {
  program: WorkoutProgram;
  day: ProgramDay;
  sessions: WorkoutSessionLog[];
}): FiveThreeOneSessionPlan | null => {
  const protocol = input.program.protocol;
  if (protocol?.kind !== 'five-three-one') {
    return null;
  }

  const mainLift = getMainLift(input.day);
  if (!mainLift) {
    return null;
  }

  const baseTrainingMaxKg = protocol.trainingMaxKg[mainLift.lift];
  if (!Number.isFinite(baseTrainingMaxKg) || baseTrainingMaxKg <= 0) {
    return null;
  }

  const progress = getFiveThreeOneProgress(input);
  if (!progress) {
    return null;
  }
  const cycle = progress.cycle;
  const weekIndex = progress.week - 1;
  const week = progress.week;
  const definition = WEEKS[weekIndex];
  const trainingMaxKg = getCycleTrainingMax(baseTrainingMaxKg, mainLift.lift, cycle);
  const cycleTrainingMaxKg = Object.fromEntries(
    Object.entries(protocol.trainingMaxKg).map(([lift, value]) => [
      lift,
      getCycleTrainingMax(value, lift as FiveThreeOneLift, cycle),
    ])
  ) as Record<FiveThreeOneLift, number>;
  const mainSetWeights = definition.percentages.map((percentage) =>
    roundToLoadableBarbellWeight(trainingMaxKg * percentage, input.program.settings?.equipment)
  ) as [number, number, number];
  const mainExercise = input.day.exercises.find((exercise) => exercise.id === mainLift.exerciseId);
  if (!mainExercise) {
    return null;
  }
  const assistancePrescriptions = Object.fromEntries(
    input.day.exercises.flatMap((exercise) => {
      const prescription = getFiveThreeOneAssistancePrescription({
        exercise,
        trainingMaxKg: cycleTrainingMaxKg,
        minPlateWeight: input.program.settings?.equipment?.minPlateWeight,
        equipment: input.program.settings?.equipment,
      });
      return prescription ? [[exercise.id, prescription]] : [];
    })
  );

  return {
    mainExerciseId: mainLift.exerciseId,
    mainLift: mainLift.lift,
    cycle,
    week,
    isDeload: definition.isDeload,
    mainSetTargets: definition.targets,
    mainSetWeights,
    isAmrapSet: definition.isAmrapSet,
    fsl: buildFslExercise({
      mainExercise,
      weightKg: mainSetWeights[0],
      isDeload: definition.isDeload,
    }),
    assistancePrescriptions,
    snapshot: {
      kind: 'five-three-one',
      cycle,
      week,
      trainingMaxKg,
      isDeload: definition.isDeload,
    },
  };
};

export const applyFiveThreeOnePlanToDay = (day: ProgramDay, plan: FiveThreeOneSessionPlan): ProgramDay => ({
  ...day,
  exercises: day.exercises.flatMap((exercise) => {
    if (exercise.id !== plan.mainExerciseId) {
      const prescription = plan.assistancePrescriptions[exercise.id];
      if (!prescription) {
        return [exercise];
      }
        return [{
          ...exercise,
          weightKg: prescription.weightKg,
          setWeights: Array.from({ length: exercise.sets }, () => prescription.weightKg),
          autoIncrementKg: prescription.autoIncrementKg,
          autoIncrementSeconds: prescription.autoIncrementSeconds ?? exercise.autoIncrementSeconds,
          metricType: prescription.metricType ?? exercise.metricType,
        }];
    }
    const plannedMainExercise: ProgramExercise = {
      ...exercise,
      sets: 3,
      reps: plan.mainSetTargets[0],
      setTargets: [...plan.mainSetTargets],
      setWeights: [...plan.mainSetWeights],
      weightKg: plan.mainSetWeights[0],
      amrapSetIndexes: [...plan.isAmrapSet],
      autoIncrementKg: 0,
    };
    return plan.fsl ? [plannedMainExercise, plan.fsl] : [plannedMainExercise];
  }),
});

export const getFiveThreeOneWeekPreview = () => WEEKS.map((week, index) => ({
  week: (index + 1) as 1 | 2 | 3 | 4,
  targets: week.targets,
  percentages: week.percentages,
  isDeload: week.isDeload,
}));
