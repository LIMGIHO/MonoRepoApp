import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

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
} from '../../domain/entities/program';
import { createId } from '../../utils/id';

type ProgramContextValue = {
  programs: WorkoutProgram[];
  presets: typeof EXERCISE_PRESETS;
  defaultSettings: ProgramSettings;
  createProgram: (draft: ProgramDraft) => WorkoutProgram;
  updateProgram: (programId: string, updater: (program: WorkoutProgram) => WorkoutProgram) => void;
  removeProgram: (programId: string) => void;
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

const DEFAULT_SETTINGS: ProgramSettings = {
  feedback: DEFAULT_FEEDBACK_SETTINGS,
  rest: DEFAULT_REST_SETTINGS,
  oneHand: DEFAULT_ONE_HAND_SETTINGS,
  autoProgressionEnabled: true,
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

const normalizeExercises = (exercises: ProgramExercise[]): ProgramExercise[] =>
  exercises.map((exercise) => ({
    ...exercise,
    sets: Number.isFinite(exercise.sets) && exercise.sets > 0 ? Math.floor(exercise.sets) : 3,
    reps: Number.isFinite(exercise.reps) && exercise.reps > 0 ? Math.floor(exercise.reps) : 8,
    restSeconds:
      Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0 ? Math.floor(exercise.restSeconds) : 90,
    weightKg:
      Number.isFinite(exercise.weightKg) && exercise.weightKg >= 0 ? Math.round(exercise.weightKg * 10) / 10 : 0,
    offlineNotes: exercise.offlineNotes ?? null,
    referenceResources: exercise.referenceResources ?? [],
    autoIncrementKg:
      Number.isFinite(exercise.autoIncrementKg ?? NaN) && (exercise.autoIncrementKg ?? 0) >= 0
        ? Math.round((exercise.autoIncrementKg ?? 0) * 10) / 10
        : 0,
    presetId: exercise.presetId,
    customId: exercise.customId,
  }));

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
  autoProgressionEnabled: settings?.autoProgressionEnabled ?? DEFAULT_SETTINGS.autoProgressionEnabled,
});

export const ProgramProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);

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
      createdAt: now,
      updatedAt: now,
    };

    setPrograms((current) => [...current, program]);
    return program;
  }, []);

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
        return {
          ...next,
          id: program.id,
          createdAt: program.createdAt,
          splitCount: next.splitCount,
          days: normalizedDays,
          settings: normalizeSettings(next.settings ?? program.settings),
          updatedAt: Date.now(),
        };
      })
    );
  }, []);

  const removeProgram = useCallback((programId: string) => {
    setPrograms((current) => current.filter((program) => program.id !== programId));
  }, []);

  const value = useMemo<ProgramContextValue>(
    () => ({
      programs,
      presets: EXERCISE_PRESETS,
      defaultSettings: DEFAULT_SETTINGS,
      createProgram,
      updateProgram,
      removeProgram,
    }),
    [createProgram, programs, removeProgram, updateProgram]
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
