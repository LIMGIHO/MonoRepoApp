import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { EXERCISE_PRESETS } from '../../domain/constants/exerciseCatalog';
import type {
  ProgramDay,
  ProgramExercise,
  ProgramDraft,
  WorkoutProgram,
  ProgramSettings,
  ProgramFeedbackSettings,
  ProgramRestSettings,
  ProgramOneHandSettings,
  ProgramEquipmentSettings,
} from '../../domain/entities/program';
import { createId } from '../../utils/id';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';
import { resolveExerciseImageKey, resolveImageKeyFromPreset } from '../../domain/exerciseImageKeys';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { STRONGLIFTS_FIVE_BY_FIVE_NOTES, refreshStrongLiftsFiveByFiveNotes } from '../../domain/constants/strongLiftsFiveByFive';

type ProgramContextValue = {
  programs: WorkoutProgram[];
  presets: typeof EXERCISE_PRESETS;
  defaultSettings: ProgramSettings;
  createProgram: (draft: ProgramDraft) => WorkoutProgram;
  updateProgram: (programId: string, updater: (program: WorkoutProgram) => WorkoutProgram) => void;
  removeProgram: (programId: string) => void;
  reloadPrograms: () => Promise<void>;
};

const ProgramContext = createContext<ProgramContextValue | undefined>(undefined);


const DEFAULT_FEEDBACK_SETTINGS: ProgramFeedbackSettings = {
  voiceCues: true,
  haptics: true,
  hapticIntensity: 'medium',
};

const DEFAULT_REST_SETTINGS: ProgramRestSettings = {
  autoStart: true,
  defaultSeconds: 90,
  backgroundNotifications: true,
  extensionSeconds: [30, 60, 120],
};

const DEFAULT_ONE_HAND_SETTINGS: ProgramOneHandSettings = {
  enabled: true,
  primaryHand: 'right',
};

const DEFAULT_EQUIPMENT_SETTINGS: ProgramEquipmentSettings = {
  barbellWeight: 20,
  availablePlates: [20, 10, 5, 2.5, 1.25],
  minPlateWeight: 0.5,
};

const DEFAULT_SETTINGS: ProgramSettings = {
  feedback: DEFAULT_FEEDBACK_SETTINGS,
  rest: DEFAULT_REST_SETTINGS,
  oneHand: DEFAULT_ONE_HAND_SETTINGS,
  equipment: DEFAULT_EQUIPMENT_SETTINGS,
  autoProgressionEnabled: true,
};

const DEFAULT_PROGRAM_NAMES = ['StrongLifts 5x5', '5x5 베이식 프로그램'];

const withDefaultFlag = (program: WorkoutProgram): WorkoutProgram => {
  const isDefault = program.isDefault ?? DEFAULT_PROGRAM_NAMES.includes(program.name);
  return program.isDefault === isDefault ? program : { ...program, isDefault };
};

const dedupeById = (programs: WorkoutProgram[]): WorkoutProgram[] => {
  const map = new Map<string, WorkoutProgram>();
  programs.forEach((p) => map.set(p.id, p));
  return Array.from(map.values());
};

const dedupeDefaultPrograms = (programs: WorkoutProgram[]): WorkoutProgram[] => {
  const latestByName = new Map<string, WorkoutProgram>();
  programs.forEach((program) => {
    if (!DEFAULT_PROGRAM_NAMES.includes(program.name)) {
      latestByName.set(`${program.id}-${program.name}`, program);
      return;
    }
    const existing = latestByName.get(program.name);
    if (!existing || (program.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
      latestByName.set(program.name, program);
    }
  });
  return Array.from(latestByName.values());
};

const normalizeDays = (splitCount: number, input: ProgramDay[]): ProgramDay[] => {
  const limited = input.slice(0, splitCount).map((day, index) => ({
    ...day,
    order: index,
    title: day.title.trim().length > 0 ? day.title : `Day ${index + 1}`,
    exercises: day.exercises ?? [],
  }));

  if (limited.length === splitCount) {
    return limited;
  }

  const result: ProgramDay[] = [...limited];
  for (let i = limited.length; i < splitCount; i += 1) {
    result.push({
      id: createId('day'),
      title: `Day ${i + 1}`,
      order: i,
      exercises: [],
    });
  }
  return result;
};

const normalizeSetTargets = (sets: number, targets: number[] | undefined, fallback: number): number[] => {
  const normalized: number[] = [];
  for (let i = 0; i < sets; i += 1) {
    const value = targets?.[i];
    normalized[i] =
      Number.isFinite(value) && (value ?? 0) > 0 ? Math.floor(value as number) : (Number.isFinite(fallback) ? fallback : 8);
  }
  return normalized;
};

const normalizeSetWeights = (sets: number, weights: number[] | undefined, fallback: number): number[] => {
  const normalized: number[] = [];
  for (let i = 0; i < sets; i += 1) {
    const value = weights?.[i];
    const base = Number.isFinite(value) ? (value as number) : fallback;
    normalized[i] = Math.max(0, Math.round(base * 10) / 10);
  }
  return normalized;
};

const normalizeExercises = (exercises: ProgramExercise[]): ProgramExercise[] =>
  exercises.map((exercise) => {
    const normalizedSets = Number.isFinite(exercise.sets) && exercise.sets > 0 ? Math.floor(exercise.sets) : 3;
    const normalizedReps = Number.isFinite(exercise.reps) && exercise.reps > 0 ? Math.floor(exercise.reps) : 8;
    const normalizedTargets = normalizeSetTargets(normalizedSets, exercise.setTargets, normalizedReps);
    const normalizedWeights = normalizeSetWeights(normalizedSets, exercise.setWeights, exercise.weightKg ?? 0);
    const metricType = exercise.metricType ?? 'weight';
    const normalizedWeight =
      Number.isFinite(exercise.weightKg) && exercise.weightKg >= 0
        ? Math.round((exercise.weightKg ?? 0) * 10) / 10
        : 0;
    const normalizedIncrement =
      Number.isFinite(exercise.autoIncrementKg ?? NaN) && (exercise.autoIncrementKg ?? 0) >= 0
        ? Math.round((exercise.autoIncrementKg ?? 0) * 10) / 10
        : 0;
    const normalizedTimeIncrement =
      Number.isFinite(exercise.autoIncrementSeconds ?? NaN) && (exercise.autoIncrementSeconds ?? 0) >= 0
        ? Math.max(0, Math.round(exercise.autoIncrementSeconds ?? 0))
        : 0;
    return {
      ...exercise,
      sets: normalizedSets,
      reps: normalizedReps,
      setTargets: normalizedTargets,
      setWeights: normalizedWeights,
      restSeconds:
        Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0 ? Math.floor(exercise.restSeconds) : 90,
      weightKg: normalizedWeight,
      offlineNotes: exercise.offlineNotes ?? null,
      referenceResources: exercise.referenceResources ?? [],
      autoIncrementKg: normalizedIncrement,
      autoIncrementSeconds: normalizedTimeIncrement,
      presetId: exercise.presetId,
      customId: exercise.customId,
      metricType,
      imageKey: resolveExerciseImageKey({
        imageKey: exercise.imageKey,
        presetId: exercise.presetId,
        customId: exercise.customId,
        name: exercise.name,
      }),
    };
  });

const findPreset = (presetId: string) => EXERCISE_PRESETS.find((preset) => preset.id === presetId);

const createPresetExercise = (
  presetId: string,
  overrides?: Partial<ProgramExercise>
): ProgramExercise => {
  const preset = findPreset(presetId);
  if (presetId === 'running') {
    const sets = overrides?.sets ?? 1;
    const seconds = overrides?.reps ?? 600;
    return {
      id: createId('exercise'),
      presetId,
      name: overrides?.name ?? preset?.name ?? '커스텀 운동',
      sets,
      reps: seconds,
      setTargets: Array.from({ length: sets }, () => seconds),
      setWeights: Array.from({ length: sets }, () => 0),
      restSeconds: overrides?.restSeconds ?? 0,
      weightKg: 0,
      notes: overrides?.notes ?? preset?.description ?? null,
      offlineNotes: overrides?.offlineNotes ?? '',
      referenceResources: overrides?.referenceResources ?? [],
      autoIncrementKg: 0,
      autoIncrementSeconds: overrides?.autoIncrementSeconds ?? 60,
      metricType: overrides?.metricType ?? 'time',
      imageKey: overrides?.imageKey ?? resolveImageKeyFromPreset(presetId),
    };
  }
  const sets = overrides?.sets ?? 5;
  const reps = overrides?.reps ?? 5;
  const restSeconds = overrides?.restSeconds ?? 90;
  return {
    id: createId('exercise'),
    presetId,
    name: overrides?.name ?? preset?.name ?? '커스텀 운동',
    sets,
    reps,
    setTargets: Array.from({ length: sets }, () => reps),
    setWeights: Array.from({ length: sets }, () => overrides?.weightKg ?? (preset?.equipment === 'bodyweight' ? 0 : 20)),
    restSeconds,
    weightKg: overrides?.weightKg ?? (preset?.equipment === 'bodyweight' ? 0 : 20),
    notes: overrides?.notes ?? null,
    offlineNotes: overrides?.offlineNotes ?? '',
    referenceResources: overrides?.referenceResources ?? [],
    autoIncrementKg: overrides?.autoIncrementKg ?? (preset?.equipment === 'bodyweight' ? 0 : 2.5),
    autoIncrementSeconds: overrides?.autoIncrementSeconds ?? 0,
    metricType: overrides?.metricType ?? 'weight',
    imageKey: overrides?.imageKey ?? resolveImageKeyFromPreset(presetId),
  };
};

const buildFiveByFiveProgram = (): WorkoutProgram => {
  const now = Date.now();
  const workoutA: ProgramDay = {
    id: createId('day'),
    title: 'Workout A',
    order: 0,
    exercises: [
      createPresetExercise('squat', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2.5,
        notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES.squat,
      }),
      createPresetExercise('bench-press', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2.5,
        notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES['bench-press'],
      }),
      createPresetExercise('barbell-row', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2.5,
        notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES['barbell-row'],
      }),
    ],
  };

  const workoutB: ProgramDay = {
    id: createId('day'),
    title: 'Workout B',
    order: 1,
    exercises: [
      createPresetExercise('squat', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2.5,
        notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES.squat,
      }),
      createPresetExercise('overhead-press', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2.5,
        notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES['overhead-press'],
      }),
      createPresetExercise('deadlift', {
        restSeconds: 180,
        sets: 1,
        reps: 5,
        autoIncrementKg: 5,
        notes: STRONGLIFTS_FIVE_BY_FIVE_NOTES.deadlift,
      }),
    ],
  };

  return {
    id: createId('program'),
    name: 'StrongLifts 5x5',
    splitCount: 2,
    days: [workoutA, workoutB],
    settings: DEFAULT_SETTINGS,
    isDefault: true,
    createdAt: now,
    updatedAt: now,
  };
};

const normalizeSettings = (settings?: ProgramSettings): ProgramSettings => ({
  feedback: {
    voiceCues: settings?.feedback?.voiceCues ?? DEFAULT_SETTINGS.feedback.voiceCues,
    haptics: settings?.feedback?.haptics ?? DEFAULT_SETTINGS.feedback.haptics,
    hapticIntensity: settings?.feedback?.hapticIntensity ?? DEFAULT_SETTINGS.feedback.hapticIntensity,
  },
  rest: {
    autoStart: settings?.rest?.autoStart ?? DEFAULT_SETTINGS.rest.autoStart,
    defaultSeconds: settings?.rest?.defaultSeconds ?? DEFAULT_SETTINGS.rest.defaultSeconds,
    backgroundNotifications:
      settings?.rest?.backgroundNotifications ?? DEFAULT_SETTINGS.rest.backgroundNotifications,
    extensionSeconds: settings?.rest?.extensionSeconds ?? [...DEFAULT_SETTINGS.rest.extensionSeconds],
  },
  oneHand: {
    enabled: settings?.oneHand?.enabled ?? DEFAULT_SETTINGS.oneHand.enabled,
    primaryHand: settings?.oneHand?.primaryHand ?? DEFAULT_SETTINGS.oneHand.primaryHand,
  },
  equipment: {
    barbellWeight: settings?.equipment?.barbellWeight ?? DEFAULT_SETTINGS.equipment.barbellWeight,
    availablePlates: settings?.equipment?.availablePlates ?? [...DEFAULT_SETTINGS.equipment.availablePlates],
    minPlateWeight: settings?.equipment?.minPlateWeight ?? DEFAULT_SETTINGS.equipment.minPlateWeight,
  },
  autoProgressionEnabled: settings?.autoProgressionEnabled ?? DEFAULT_SETTINGS.autoProgressionEnabled,
});

export const ProgramProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthContext();
  const storageUserId = user?.provider === 'google' ? user.id : 'local';
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);

  const reloadPrograms = useCallback(async () => {
    await AppStorage.init();
    const stored = await AppStorage.getPrograms(storageUserId);
    if (stored.length === 0) {
      const starter = buildFiveByFiveProgram();
      setPrograms([starter]);
      await AppStorage.saveProgram(starter, storageUserId);
      return;
    }
    const normalized = dedupeDefaultPrograms(
      dedupeById(stored).map((program) => refreshStrongLiftsFiveByFiveNotes(withDefaultFlag(program)))
    );
    setPrograms(normalized);
    normalized.forEach((program) => {
      const original = stored.find((p) => p.id === program.id);
      if (original && program !== original) {
        AppStorage.saveProgram(program, storageUserId).catch(console.error);
      }
    });
  }, [storageUserId]);

  useEffect(() => {
    reloadPrograms().catch(console.error);
  }, [reloadPrograms]);

  useEffect(() => {
    SyncService.onProgramsSynced = reloadPrograms;
    return () => {
      SyncService.onProgramsSynced = null;
    };
  }, [reloadPrograms]);

  const createProgram = useCallback((draft: ProgramDraft) => {
    const now = Date.now();
    const normalizedDays = normalizeDays(draft.splitCount, draft.days).map((day, index) => ({
      ...day,
      order: index,
      exercises: normalizeExercises(day.exercises ?? []),
    }));

    const program: WorkoutProgram = {
      id: draft.id ?? createId('program'),
      name: draft.name.trim().length > 0 ? draft.name.trim() : '새 운동 프로그램',
      splitCount: draft.splitCount,
      days: normalizedDays,
      settings: normalizeSettings(draft.settings),
      isDefault: draft.isDefault ?? false,
      origin: draft.origin ?? 'manual',
      aiMetadata: draft.aiMetadata,
      createdAt: now,
      updatedAt: now,
    };

    setPrograms((current) => {
      const next = [...current.filter((p) => p.id !== program.id), program].sort((a, b) => b.updatedAt - a.updatedAt);
      return next;
    });
    AppStorage.saveProgram(program, storageUserId).catch(console.error);
    return program;
  }, [storageUserId]);

  const updateProgram = useCallback((programId: string, updater: (program: WorkoutProgram) => WorkoutProgram) => {
    setPrograms((current) =>
      current.map((program) => {
        if (program.id !== programId) {
          return program;
        }
        const next = updater(program);
        const normalizedDays = normalizeDays(next.splitCount, next.days ?? []).map((day, index) => ({
          ...day,
          order: index,
          exercises: normalizeExercises(day.exercises ?? []),
        }));
        const updatedProgram = {
          ...next,
          id: program.id,
          createdAt: program.createdAt,
          splitCount: next.splitCount,
          days: normalizedDays,
          settings: normalizeSettings(next.settings ?? program.settings),
          isDefault: next.isDefault ?? program.isDefault ?? false,
          updatedAt: Date.now(),
        };
        AppStorage.saveProgram(updatedProgram, storageUserId).catch(console.error);
        return updatedProgram;
      })
    );
  }, [storageUserId]);

  const removeProgram = useCallback((programId: string) => {
    setPrograms((current) => current.filter((program) => program.id !== programId));
    AppStorage.deleteProgram(programId, storageUserId).catch(console.error);
  }, [storageUserId]);

  const value = useMemo<ProgramContextValue>(
    () => ({
      programs,
      presets: EXERCISE_PRESETS,
      defaultSettings: DEFAULT_SETTINGS,
      createProgram,
      updateProgram,
      removeProgram,
      reloadPrograms,
    }),
    [createProgram, programs, reloadPrograms, removeProgram, updateProgram]
  );

  return <ProgramContext.Provider value={value}>{children}</ProgramContext.Provider>;
};

export const useProgramContext = (): ProgramContextValue => {
  const value = useContext(ProgramContext);
  if (!value) {
    throw new Error('useProgramContext must be used within ProgramProvider');
  }
  return value;
};
