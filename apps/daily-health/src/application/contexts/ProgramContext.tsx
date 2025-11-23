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
} from '../../domain/entities/program';
import { createId } from '../../utils/id';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { resolveExerciseImageKey, resolveImageKeyFromPreset } from '../../domain/exerciseImageKeys';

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

const normalizeSetTargets = (sets: number, targets: number[] | undefined, fallback: number): number[] => {
  const normalized: number[] = [];
  for (let i = 0; i < sets; i += 1) {
    const value = targets?.[i];
    normalized[i] =
      Number.isFinite(value) && (value ?? 0) > 0 ? Math.floor(value as number) : (Number.isFinite(fallback) ? fallback : 8);
  }
  return normalized;
};

const normalizeExercises = (exercises: ProgramExercise[]): ProgramExercise[] =>
  exercises.map((exercise) => {
    const normalizedSets = Number.isFinite(exercise.sets) && exercise.sets > 0 ? Math.floor(exercise.sets) : 3;
    const normalizedReps = Number.isFinite(exercise.reps) && exercise.reps > 0 ? Math.floor(exercise.reps) : 8;
    const normalizedTargets = normalizeSetTargets(normalizedSets, exercise.setTargets, normalizedReps);
    const metricType = exercise.metricType ?? 'weight';
    const normalizedWeight =
      metricType === 'weight' && Number.isFinite(exercise.weightKg) && exercise.weightKg >= 0
        ? Math.round((exercise.weightKg ?? 0) * 10) / 10
        : 0;
    const normalizedIncrement =
      Number.isFinite(exercise.autoIncrementKg ?? NaN) && (exercise.autoIncrementKg ?? 0) >= 0
        ? Math.round((exercise.autoIncrementKg ?? 0) * 10) / 10
        : 0;
    return {
      ...exercise,
      sets: normalizedSets,
      reps: normalizedReps,
      setTargets: normalizedTargets,
      restSeconds:
        Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0 ? Math.floor(exercise.restSeconds) : 90,
      weightKg: normalizedWeight,
      offlineNotes: exercise.offlineNotes ?? null,
      referenceResources: exercise.referenceResources ?? [],
      autoIncrementKg: normalizedIncrement,
      presetId: exercise.presetId,
      customId: exercise.customId,
      metricType,
      imageKey: resolveExerciseImageKey({
        imageKey: exercise.imageKey,
        presetId: exercise.presetId,
        customId: exercise.customId,
      }),
    };
  });

const findPreset = (presetId: string) => EXERCISE_PRESETS.find((preset) => preset.id === presetId);

const createPresetExercise = (
  presetId: string,
  overrides?: Partial<ProgramExercise>
): ProgramExercise => {
  const preset = findPreset(presetId);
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
    restSeconds,
    weightKg: overrides?.weightKg ?? (preset?.equipment === 'bodyweight' ? 0 : 20),
    notes: overrides?.notes ?? null,
    offlineNotes: overrides?.offlineNotes ?? '',
    referenceResources: overrides?.referenceResources ?? [],
    autoIncrementKg: overrides?.autoIncrementKg ?? (preset?.equipment === 'bodyweight' ? 0 : 2.5),
    metricType: overrides?.metricType ?? 'weight',
    imageKey: overrides?.imageKey ?? resolveImageKeyFromPreset(presetId),
  };
};

const buildFiveByFiveProgram = (): WorkoutProgram => {
  const now = Date.now();
  const heavySquatDay: ProgramDay = {
    id: createId('day'),
    title: 'Day 1 · Heavy Squat',
    order: 0,
    exercises: [
      createPresetExercise('squat', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2.5,
        notes: '정식 5x5 루틴의 메인 스쿼트. 세션마다 2.5kg 증량을 목표.',
      }),
      createPresetExercise('bench-press', {
        restSeconds: 150,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2,
        notes: '가슴 메인 컴파운드 5x5. 성공 시 2kg 상향.',
      }),
      createPresetExercise('barbell-row', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        autoIncrementKg: 1.5,
        notes: '상체 당김 메인 5x5. 상체 45° 각도 유지.',
      }),
      createPresetExercise('plank', {
        sets: 3,
        reps: 45,
        restSeconds: 60,
        notes: '코어 고정 45초 × 3세트.',
      }),
    ],
  };

  const heavyPullDay: ProgramDay = {
    id: createId('day'),
    title: 'Day 2 · Heavy Pull',
    order: 1,
    exercises: [
      createPresetExercise('deadlift', {
        restSeconds: 180,
        sets: 5,
        reps: 5,
        autoIncrementKg: 5,
        notes: '5x5 데드리프트. 주차마다 2.5~5kg 증량.',
      }),
      createPresetExercise('overhead-press', {
        restSeconds: 150,
        sets: 5,
        reps: 5,
        autoIncrementKg: 1,
        notes: '어깨·삼두 중심 프레스 5x5.',
      }),
      createPresetExercise('pull-up', {
        restSeconds: 90,
        sets: 5,
        reps: 5,
        notes: '체중 풀업 5x5. 필요 시 랫풀다운으로 대체.',
      }),
      createPresetExercise('leg-raise', {
        sets: 3,
        reps: 12,
        restSeconds: 60,
        notes: '복근 보강 12회 × 3세트.',
      }),
    ],
  };

  const lowerVolumeDay: ProgramDay = {
    id: createId('day'),
    title: 'Day 3 · Lower Volume',
    order: 2,
    exercises: [
      createPresetExercise('front-squat', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        autoIncrementKg: 1.5,
        notes: '메인 대비 80~85% 중량으로 폼·볼륨 확보.',
      }),
      createPresetExercise('romanian-deadlift', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2,
        notes: '햄스트링·둔근 5x5 볼륨.',
      }),
      createPresetExercise('leg-press', {
        restSeconds: 90,
        sets: 5,
        reps: 5,
        autoIncrementKg: 5,
        notes: '무릎 부담을 낮춘 보강용 5x5.',
      }),
      createPresetExercise('lunge', {
        restSeconds: 90,
        sets: 4,
        reps: 8,
        notes: '각 다리 8회 컨트롤. 균형 유지.',
      }),
    ],
  };

  const upperVolumeDay: ProgramDay = {
    id: createId('day'),
    title: 'Day 4 · Upper Volume',
    order: 3,
    exercises: [
      createPresetExercise('bench-press', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        name: '벤치프레스(볼륨)',
        autoIncrementKg: 1.5,
        notes: 'Heavy day 대비 90% 중량, 템포 3-1-1.',
      }),
      createPresetExercise('incline-bench', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        autoIncrementKg: 1.5,
        notes: '상부 가슴 보강 5x5.',
      }),
      createPresetExercise('barbell-row', {
        restSeconds: 90,
        sets: 5,
        reps: 5,
        name: '바벨 로우(볼륨)',
        autoIncrementKg: 1,
        notes: '탑 포지션 1초 정지 후 하강.',
      }),
      createPresetExercise('shoulder-lateral-raise', {
        restSeconds: 60,
        sets: 4,
        reps: 12,
        notes: '어깨 보강 12회 × 4세트.',
      }),
      createPresetExercise('tricep-pushdown', {
        restSeconds: 60,
        sets: 4,
        reps: 12,
        notes: '삼두 마무리 12회 × 4세트.',
      }),
      createPresetExercise('bicep-curl', {
        restSeconds: 60,
        sets: 4,
        reps: 10,
        notes: '바벨 컬 10회 × 4세트. 팔꿈치 고정.',
      }),
    ],
  };

  const powerCoreDay: ProgramDay = {
    id: createId('day'),
    title: 'Day 5 · Power & Core',
    order: 4,
    exercises: [
      createPresetExercise('squat', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        name: '스쿼트(테크닉)',
        autoIncrementKg: 1.5,
        notes: '70~75% 중량으로 속도·폼 점검 5x5.',
      }),
      createPresetExercise('overhead-press', {
        restSeconds: 120,
        sets: 5,
        reps: 5,
        name: '푸시프레스(파워)',
        autoIncrementKg: 1,
        notes: '가볍게 폭발적인 5x5.',
      }),
      createPresetExercise('hip-thrust', {
        restSeconds: 90,
        sets: 5,
        reps: 5,
        autoIncrementKg: 2,
        notes: '둔근 파워 빌드업 5x5.',
      }),
      createPresetExercise('farmer-walk', {
        restSeconds: 60,
        sets: 4,
        reps: 40,
        notes: '40m 혹은 40초 진행. 그립과 코어 강화.',
      }),
      createPresetExercise('plank', {
        restSeconds: 45,
        sets: 3,
        reps: 60,
        notes: '60초 버티기 3세트로 마무리.',
      }),
    ],
  };

  return {
    id: createId('program'),
    name: '5x5 베이식 프로그램',
    splitCount: 5,
    days: [heavySquatDay, heavyPullDay, lowerVolumeDay, upperVolumeDay, powerCoreDay],
    settings: DEFAULT_SETTINGS,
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
  autoProgressionEnabled: settings?.autoProgressionEnabled ?? DEFAULT_SETTINGS.autoProgressionEnabled,
});

export const ProgramProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);

  useEffect(() => {
    AppStorage.init();
    AppStorage.getPrograms()
      .then((stored) => {
        if (stored.length === 0) {
          const starter = buildFiveByFiveProgram();
          setPrograms([starter]);
          return AppStorage.saveProgram(starter);
        }
        setPrograms(stored);
        return Promise.resolve();
      });
  }, []);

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

    setPrograms((current) => {
      const next = [...current.filter((p) => p.id !== program.id), program].sort((a, b) => b.updatedAt - a.updatedAt);
      return next;
    });
    AppStorage.saveProgram(program).catch(console.error);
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
        const updatedProgram = {
          ...next,
          id: program.id,
          createdAt: program.createdAt,
          splitCount: next.splitCount,
          days: normalizedDays,
          settings: normalizeSettings(next.settings ?? program.settings),
          updatedAt: Date.now(),
        };
        AppStorage.saveProgram(updatedProgram).catch(console.error);
        return updatedProgram;
      })
    );
  }, []);

  const removeProgram = useCallback((programId: string) => {
    setPrograms((current) => current.filter((program) => program.id !== programId));
    AppStorage.deleteProgram(programId).catch(console.error);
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
