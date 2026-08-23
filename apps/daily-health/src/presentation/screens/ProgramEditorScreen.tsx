import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  InteractionManager,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useProgramContext } from '../../application/contexts/ProgramContext';
import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import type {
  ExerciseReference,
  PresetExercise,
  ProgramDay,
  ProgramExercise,
  ProgramEquipmentSettings,
  ProgramSettings,
  WorkoutProgram,
  FiveThreeOneLift,
  StrongLiftsFiveByFiveLift,
} from '../../domain/entities/program';
import { resolveExerciseImageKey, resolveImageKeyFromPreset } from '../../domain/exerciseImageKeys';
import { createId } from '../../utils/id';
import { NumericStepper } from '../components/NumericStepper';
import { OptionPills } from '../components/OptionPills';
import { ToggleRow } from '../components/ToggleRow';
import { ExerciseImage } from '../components/ExerciseImage';
import { OneRepMaxSuggestModal } from '../components/OneRepMaxSuggestModal';
import { getExerciseImageSource } from '../assets/exerciseImages';
import { RootStackParamList } from '../navigation/types';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { usePremiumContext } from '../../application/contexts/PremiumContext';
import { useNonPremiumInterstitial } from '../../infrastructure/ads/useNonPremiumInterstitial';
import { FiveThreeOneSetupModal } from '../components/FiveThreeOneSetupModal';
import { FiveThreeOneProgramGuide } from '../components/FiveThreeOneProgramGuide';
import { StrongLiftsSetupModal } from '../components/StrongLiftsSetupModal';
import {
  applyFiveThreeOneAssistancePrescriptions,
  getFiveThreeOneProgress,
  isFiveThreeOneMainLift,
  isFiveThreeOneProgram as detectFiveThreeOneProgram,
  requiresFiveThreeOneTrainingMax,
} from '../../domain/programProtocols/fiveThreeOne';
import {
  applyStrongLiftsStartingWeightsToProgram,
  isStrongLiftsFiveByFiveProgram,
  requiresStrongLiftsStartingWeights,
} from '../../domain/programProtocols/strongLiftsFiveByFive';

type Props = NativeStackScreenProps<RootStackParamList, 'ProgramEditor'>;

const CORE_PRESET_IDS = new Set([
  'squat',
  'bench-press',
  'deadlift',
  'overhead-press',
  'pull-up',
  'barbell-row',
  'leg-press',
  'lunge',
  'plank',
  'running',
]);

const STRONGLIFTS_LIFT_IDS = new Set<StrongLiftsFiveByFiveLift>([
  'squat',
  'bench-press',
  'barbell-row',
  'overhead-press',
  'deadlift',
]);

const hasOnlyLegacyStrongLiftsDefaultWeights = (program: WorkoutProgram): boolean => {
  if (program.protocol?.kind !== 'stronglifts-5x5') return false;
  const liftExercises = program.days
    .flatMap((day) => day.exercises)
    .filter((exercise) => exercise.presetId && STRONGLIFTS_LIFT_IDS.has(exercise.presetId as StrongLiftsFiveByFiveLift));
  return liftExercises.length > 0 && liftExercises.every(
    (exercise) => exercise.weightKg === 20 && (exercise.setWeights ?? []).every((weight) => weight === 20),
  );
};

const clampByMetric = (value: number, type: 'weight' | 'reps' | 'time' = 'reps', min = 1) => {
  const max = type === 'time' ? 36000 : 300; // 10 hours for time, 300 for reps
  return Math.min(Math.max(value, min), max);
};

const formatMetricValue = (value: number, type: 'weight' | 'reps' | 'time'): string => {
  if (type !== 'time') return String(value);
  if (value < 60) return `${value}초`;
  const hrs = Math.floor(value / 3600);
  const mins = Math.floor((value % 3600) / 60);
  const secs = value % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
};

const normalizeSetTargets = (exercise: ProgramExercise): number[] => {
  const fallback = exercise.reps;
  const base = exercise.setTargets ?? [];
  const normalized: number[] = [];
  for (let i = 0; i < exercise.sets; i += 1) {
    normalized[i] = base[i] ?? fallback;
  }
  return normalized;
};

const normalizeSetWeights = (exercise: ProgramExercise): number[] => {
  const baseWeight = exercise.weightKg ?? 0;
  const base = exercise.setWeights ?? [];
  const normalized: number[] = [];
  for (let i = 0; i < exercise.sets; i += 1) {
    const value = base[i];
    normalized[i] = Number.isFinite(value) ? Math.max(0, Math.round((value ?? baseWeight) * 10) / 10) : baseWeight;
  }
  return normalized;
};

const formatWeightInput = (weight: number | undefined): string => {
  if (!Number.isFinite(weight)) {
    return '';
  }
  const rounded = Math.round((weight ?? 0) * 10) / 10;
  const fixed = rounded.toFixed(1);
  return fixed.endsWith('.0') ? fixed.slice(0, -2) : fixed;
};

const buildSetWeightKey = (exerciseId: string, setIndex: number) => `${exerciseId}-${setIndex}`;

const parseSetWeightInput = (text: string): number | null => {
  const normalized = text.replace(',', '.').trim();
  if (normalized.length === 0 || normalized === '.' || normalized === '-') {
    return null;
  }
  if (normalized.endsWith('.')) {
    return null;
  }
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return null;
  }
  const value = Number.parseFloat(normalized);
  if (!Number.isFinite(value)) {
    return null;
  }
  return value;
};

const parseTimeToSeconds = (text: string): number | null => {
  const cleaned = text.trim().replace(/\s/g, '');
  if (!cleaned) return null;

  // 1:20:30 또는 5:00 형태 파싱
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    if (parts.length === 2) {
      const mins = parseInt(parts[0], 10);
      const secs = parseInt(parts[1], 10);
      if (Number.isNaN(mins) || Number.isNaN(secs)) return null;
      return mins * 60 + secs;
    }
    if (parts.length === 3) {
      const hrs = parseInt(parts[0], 10);
      const mins = parseInt(parts[1], 10);
      const secs = parseInt(parts[2], 10);
      if (Number.isNaN(hrs) || Number.isNaN(mins) || Number.isNaN(secs)) return null;
      return hrs * 3600 + mins * 60 + secs;
    }
  }

  // 숫자만 있는 경우 초 단위로 간주
  if (/^\d+$/.test(cleaned)) {
    return parseInt(cleaned, 10);
  }

  return null;
};

const formatRestDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  if (mins === 0) {
    return `${secs}초`;
  }
  if (secs === 0) {
    return `${mins}분`;
  }
  return `${mins}분 ${secs}초`;
};

const cloneReference = (reference: ExerciseReference): ExerciseReference => ({
  ...reference,
});

const cloneExercise = (exercise: ProgramExercise): ProgramExercise => ({
  ...exercise,
  referenceResources: exercise.referenceResources.map(cloneReference),
  setTargets: exercise.setTargets ? [...exercise.setTargets] : undefined,
  setWeights: exercise.setWeights ? [...exercise.setWeights] : undefined,
});

const METRIC_OPTIONS = [
  { value: 'weight', label: '무게' },
  { value: 'reps', label: '반복' },
  { value: 'time', label: '시간' },
] as const;

const cloneDay = (day: ProgramDay, order: number): ProgramDay => ({
  id: createId('day'),
  title: day.title,
  order,
  exercises: day.exercises.map(cloneExercise),
});

const buildEmptyDay = (order: number): ProgramDay => ({
  id: createId('day'),
  title: `Day ${order + 1}`,
  order,
  exercises: [],
});

const ensureDays = (splitCount: number, current: ProgramDay[]): ProgramDay[] => {
  const normalized = current
    .slice(0, splitCount)
    .map((day, index) => ({
      ...day,
      order: index,
      title: day.title.trim().length > 0 ? day.title : `Day ${index + 1}`,
      exercises: day.exercises.map(cloneExercise),
    }));

  if (normalized.length === splitCount) {
    return normalized;
  }

  const result: ProgramDay[] = [...normalized];
  for (let i = normalized.length; i < splitCount; i += 1) {
    result.push(buildEmptyDay(i));
  }

  return result;
};

const createExerciseFromPreset = (preset: PresetExercise): ProgramExercise => {
  if (preset.id === 'running') {
    const sets = 1;
    const seconds = 600;
    return {
      id: createId('exercise'),
      presetId: preset.id,
      name: preset.name,
      sets,
      reps: seconds,
      setTargets: [seconds],
      setWeights: [0],
      restSeconds: 0,
      weightKg: 0,
      notes: preset.description ?? null,
      offlineNotes: null,
      referenceResources: [],
      autoIncrementKg: 0,
      autoIncrementSeconds: 60,
      metricType: 'time',
      imageKey: resolveImageKeyFromPreset(preset.id),
    };
  }

  return {
    id: createId('exercise'),
    presetId: preset.id,
    name: preset.name,
    sets: 3,
    reps: preset.primaryMuscle === '전신' ? 5 : 8,
    setTargets: Array.from({ length: 3 }, () => (preset.primaryMuscle === '전신' ? 5 : 8)),
    setWeights: Array.from({ length: 3 }, () => (preset.equipment === 'bodyweight' ? 0 : 20)),
    restSeconds: preset.primaryMuscle === '전신' ? 150 : 90,
    weightKg: preset.equipment === 'bodyweight' ? 0 : 20,
    notes: preset.description ?? null,
    offlineNotes: null,
    referenceResources: [],
    autoIncrementKg: preset.equipment === 'bodyweight' ? 0 : 2.5,
    metricType: 'weight',
    imageKey: resolveImageKeyFromPreset(preset.id),
  };
};

const createCustomExercise = (name: string): ProgramExercise => ({
  id: createId('exercise'),
  customId: createId('custom'),
  name,
  sets: 3,
  reps: 10,
  setTargets: Array.from({ length: 3 }, () => 10),
  setWeights: Array.from({ length: 3 }, () => 0),
  restSeconds: 90,
  weightKg: 0,
  notes: null,
  offlineNotes: '',
  referenceResources: [],
  autoIncrementKg: 0,
  metricType: 'weight',
  imageKey: 'custom',
});

const cloneSettings = (settings: ProgramSettings): ProgramSettings => ({
  feedback: {
    voiceCues: settings.feedback.voiceCues,
    haptics: settings.feedback.haptics,
    hapticIntensity: settings.feedback.hapticIntensity,
  },
  rest: {
    autoStart: settings.rest.autoStart,
    defaultSeconds: settings.rest.defaultSeconds,
    backgroundNotifications: settings.rest.backgroundNotifications,
    extensionSeconds: [...settings.rest.extensionSeconds],
  },
  oneHand: {
    enabled: settings.oneHand.enabled,
    primaryHand: settings.oneHand.primaryHand,
  },
  equipment: {
    barbellWeight: settings.equipment.barbellWeight,
    availablePlates: [...settings.equipment.availablePlates],
    minPlateWeight: settings.equipment.minPlateWeight,
  },
  autoProgressionEnabled: settings.autoProgressionEnabled,
});

const roundToStep = (value: number, step: number): number => {
  if (step <= 0) return value;
  const rounded = Math.round(value / step) * step;
  return Math.round(rounded * 100) / 100;
};

// 바벨의 실중량은 원판 조합과 별개로 직접 설정한다.
const BARBELL_WEIGHT_STEP_KG = 0.5;

const normalizeRepsIncrementOnMetricChange = (value?: number | null): number => {
  if (!Number.isFinite(value)) {
    return 1;
  }
  const numeric = value as number;
  if (!Number.isInteger(numeric) || numeric <= 0) {
    return 1;
  }
  return numeric;
};

const normalizeWeightIncrementOnMetricChange = (
  value: number | null | undefined,
  minPlateWeight?: number
): number => {
  if (Number.isFinite(value) && (value as number) > 0) {
    return Math.round((value as number) * 10) / 10;
  }
  const step = minPlateWeight && minPlateWeight > 0 ? minPlateWeight : 0.5;
  return Math.max(step, Math.round(step * 2 * 10) / 10);
};

const moveItem = <T,>(items: T[], from: number, to: number): T[] => {
  if (from === to || from < 0 || from >= items.length || to < 0 || to >= items.length) {
    return items;
  }
  const clone = [...items];
  const [removed] = clone.splice(from, 1);
  clone.splice(to, 0, removed);
  return clone;
};

export const ProgramEditorScreen: React.FC<Props> = ({ navigation, route }) => {
  const { programId } = route.params ?? {};
  const { programs, presets, createProgram, updateProgram, removeProgram, defaultSettings } = useProgramContext();
  const { sessions } = useWorkoutLogContext();
  const { isActivePremium, loadingPremium } = usePremiumContext();
  const { showIfEligible: showInterstitial } = useNonPremiumInterstitial();
  const { width: windowWidth } = useWindowDimensions();

  const existingProgram = useMemo<WorkoutProgram | undefined>(
    () => programs.find((program) => program.id === programId),
    [programId, programs]
  );

  const baseSettings = useMemo(
    () => cloneSettings(existingProgram?.settings ?? defaultSettings),
    [defaultSettings, existingProgram]
  );

  const initialSplitCount =
    existingProgram?.splitCount ?? Math.max(existingProgram?.days.length ?? 0, 1);

  const [name, setName] = useState(existingProgram?.name ?? '');
  const [splitCount, setSplitCount] = useState(initialSplitCount);
  const [days, setDays] = useState<ProgramDay[]>(ensureDays(initialSplitCount, existingProgram?.days ?? []));
  const [settings, setSettings] = useState<ProgramSettings>(baseSettings);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [targetDayId, setTargetDayId] = useState<string | null>(null);
  const [customExerciseName, setCustomExerciseName] = useState('');
  const [selectedDayId, setSelectedDayId] = useState<string | null>(null);
  const [expandedExercises, setExpandedExercises] = useState<Record<string, boolean>>({});
  const [barbellPresetOpen, setBarbellPresetOpen] = useState(false);
  const [minPlatePresetOpen, setMinPlatePresetOpen] = useState(false);
  const [repInputTarget, setRepInputTarget] = useState<{
    dayId: string;
    exerciseId: string;
    scope: 'all' | number;
    kind: 'reps' | 'weight';
  } | null>(null);

  const targetExerciseForInput = useMemo(() => {
    if (!repInputTarget) return null;
    const day = days.find((d) => d.id === repInputTarget.dayId);
    return day?.exercises.find((ex) => ex.id === repInputTarget.exerciseId) ?? null;
  }, [repInputTarget, days]);

  const [oneRepMaxTarget, setOneRepMaxTarget] = useState<{ dayId: string; exerciseId: string } | null>(null);
  const [fiveThreeOneSetupVisible, setFiveThreeOneSetupVisible] = useState(false);
  const [strongLiftsSetupVisible, setStrongLiftsSetupVisible] = useState(false);

  const isFiveThreeOneProgram = detectFiveThreeOneProgram(existingProgram);
  const isStrongLiftsProgram = isStrongLiftsFiveByFiveProgram(existingProgram);
  const needsFiveThreeOneTrainingMax = requiresFiveThreeOneTrainingMax(existingProgram);
  const needsStrongLiftsStartingWeights = requiresStrongLiftsStartingWeights(existingProgram);

  useEffect(() => {
    if (needsFiveThreeOneTrainingMax) {
      setFiveThreeOneSetupVisible(true);
    }
  }, [existingProgram?.id, needsFiveThreeOneTrainingMax]);

  useEffect(() => {
    if (needsStrongLiftsStartingWeights) {
      setStrongLiftsSetupVisible(true);
    }
  }, [existingProgram?.id, needsStrongLiftsStartingWeights]);

  useEffect(() => {
    const strongLiftsProtocol = existingProgram?.protocol;
    if (!existingProgram || strongLiftsProtocol?.kind !== 'stronglifts-5x5') return;
    if (!hasOnlyLegacyStrongLiftsDefaultWeights(existingProgram)) return;
    const updatedProgram = applyStrongLiftsStartingWeightsToProgram(existingProgram, strongLiftsProtocol.startingWeightsKg);
    setDays(updatedProgram.days);
    updateProgram(
      existingProgram.id,
      () => updatedProgram,
    );
  }, [existingProgram, updateProgram]);

  const fiveThreeOneProgress = useMemo(
    () => (existingProgram?.protocol?.kind === 'five-three-one' ? getFiveThreeOneProgress({ program: existingProgram, sessions }) : null),
    [existingProgram, sessions]
  );

  const saveFiveThreeOneTrainingMax = useCallback(
    (trainingMaxKg: Record<FiveThreeOneLift, number>, equipment: ProgramEquipmentSettings) => {
      if (!existingProgram) return;
      setSettings((prev) => ({ ...prev, equipment: { ...equipment, availablePlates: [...equipment.availablePlates] } }));
      updateProgram(existingProgram.id, (program) =>
        applyFiveThreeOneAssistancePrescriptions({
          ...program,
          settings: {
            ...program.settings,
            equipment,
          },
          protocol: {
            kind: 'five-three-one',
            trainingMaxKg,
            configuredAt:
              program.protocol?.kind === 'five-three-one' ? program.protocol.configuredAt : Date.now(),
            assistanceProgressionByExerciseId:
              program.protocol?.kind === 'five-three-one'
                ? program.protocol.assistanceProgressionByExerciseId
                : undefined,
          },
        })
      );
      setFiveThreeOneSetupVisible(false);
    },
    [existingProgram, updateProgram]
  );

  const saveStrongLiftsStartingWeights = useCallback(
    (startingWeightsKg: Record<StrongLiftsFiveByFiveLift, number>) => {
      if (!existingProgram) return;
      const updatedProgram = applyStrongLiftsStartingWeightsToProgram(existingProgram, startingWeightsKg);
      setDays(updatedProgram.days);
      updateProgram(existingProgram.id, () => updatedProgram);
      setStrongLiftsSetupVisible(false);
    },
    [existingProgram, updateProgram]
  );

  const oneRepMaxExercise = useMemo(() => {
    if (!oneRepMaxTarget) return null;
    const day = days.find((d) => d.id === oneRepMaxTarget.dayId);
    return day?.exercises.find((ex) => ex.id === oneRepMaxTarget.exerciseId) ?? null;
  }, [oneRepMaxTarget, days]);

  const [repInputValue, setRepInputValue] = useState('');
  const repInputRef = useRef<TextInput | null>(null);
  const [bulkAdjustMode, setBulkAdjustMode] = useState<Record<string, 'reps' | 'weight'>>({});
  const [setWeightInputs, setSetWeightInputs] = useState<Record<string, string>>({});
  const [undoDay, setUndoDay] = useState<{ day: ProgramDay; index: number } | null>(null);
  const [renamingExerciseId, setRenamingExerciseId] = useState<string | null>(null);
  const [renamingValue, setRenamingValue] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isSavingRef = useRef(false);

  const presetCatalog = useMemo(() => {
    const coreOnly = presets.filter((preset) => CORE_PRESET_IDS.has(preset.id));
    return coreOnly.length > 0 ? coreOnly : presets;
  }, [presets]);

  const setCircleLayout = useMemo(() => {
    const columns = 5;
    const gap = 8;
    // ScrollView(20) + dayCard(18) + exerciseCard(16) = 54 * 2 = 108
    const totalHorizontalPadding = (20 + 18 + 16) * 2 + 8;
    const usableWidth = windowWidth - totalHorizontalPadding;
    const totalGapWidth = gap * (columns - 1);
    const wrapperWidth = (usableWidth - totalGapWidth) / columns;
    // circleSize를 wrapperWidth에 더 가깝게(여유 2px) 키우고 최대치도 52로 상향
    const circleSize = Math.max(34, Math.min(wrapperWidth - 2, 52));
    return { columns, gap, wrapperWidth, circleSize };
  }, [windowWidth]);

  useEffect(() => {
    setDays((prev) => ensureDays(splitCount, prev));
  }, [splitCount]);

  useEffect(() => {
    setSettings(cloneSettings(baseSettings));
  }, [baseSettings]);

  useEffect(() => {
    if (!repInputTarget) {
      return;
    }

    let cancelled = false;
    const focus = () => {
      if (cancelled) return;
      repInputRef.current?.focus();
    };

    const task = InteractionManager.runAfterInteractions(() => {
      focus();
      setTimeout(focus, 120);
      setTimeout(focus, 280);
    });

    return () => {
      cancelled = true;
      task.cancel?.();
    };
  }, [repInputTarget]);

  useEffect(() => {
    if (!selectedDayId && days.length > 0) {
      setSelectedDayId(days[0].id);
      return;
    }

    if (selectedDayId && !days.some((day) => day.id === selectedDayId)) {
      setSelectedDayId(days[0]?.id ?? null);
    }
  }, [days, selectedDayId]);

  useEffect(() => {
    setExpandedExercises((prev) => {
      const validIds = new Set<string>();
      days.forEach((day) => {
        day.exercises.forEach((exercise) => validIds.add(exercise.id));
      });

      const next: Record<string, boolean> = {};
      validIds.forEach((id) => {
        next[id] = prev[id] ?? false;
      });
      return next;
    });
  }, [days]);

  const handleAddNewDay = useCallback(() => {
    setDays((prev) => {
      if (prev.length >= 7) {
        Alert.alert('분할 제한', '최대 7분할까지만 구성할 수 있어요.');
        return prev;
      }
      const next = [...prev, buildEmptyDay(prev.length)];
      setSplitCount((count) => Math.min(7, Math.max(count, next.length)));
      return next;
    });
  }, []);

  const handleRemoveDay = useCallback(
    (dayId: string) => {
      setDays((prev) => {
        if (prev.length <= 1) {
          Alert.alert('분할 삭제', '최소 한 개의 분할은 유지해야 해요.');
          return prev;
        }
        const index = prev.findIndex((day) => day.id === dayId);
        if (index < 0) {
          return prev;
        }
        const removedDay = prev[index];
        const filtered = prev.filter((day) => day.id !== dayId).map((day, order) => ({ ...day, order }));
        setSplitCount(filtered.length);
        const fallback = filtered[Math.max(0, Math.min(index, filtered.length - 1))]?.id ?? filtered[0]?.id ?? null;
        setUndoDay({ day: removedDay, index });
        if (selectedDayId === dayId) {
          setSelectedDayId(fallback);
        }
        return filtered;
      });
    },
    [selectedDayId]
  );

  const handleUndoRemoveDay = useCallback(() => {
    if (!undoDay) {
      return;
    }
    setDays((prev) => {
      const next = [...prev];
      next.splice(undoDay.index, 0, { ...undoDay.day, order: undoDay.index });
      const reordered = next.map((day, order) => ({ ...day, order }));
      setSplitCount(reordered.length);
      return reordered;
    });
    setSelectedDayId(undoDay.day.id);
    setUndoDay(null);
  }, [undoDay]);

  const updateDay = useCallback((dayId: string, updater: (day: ProgramDay) => ProgramDay) => {
    setDays((prev) =>
      prev.map((day) => {
        if (day.id !== dayId) {
          return day;
        }
        return updater(day);
      })
    );
  }, []);

  const handleChangeDayTitle = useCallback(
    (dayId: string, title: string) => {
      updateDay(dayId, (day) => ({
        ...day,
        title,
      }));
    },
    [updateDay]
  );

  const handleMoveDay = useCallback(
    (dayId: string, direction: -1 | 1) => {
      setDays((prev) => {
        const index = prev.findIndex((day) => day.id === dayId);
        if (index < 0) {
          return prev;
        }
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= prev.length) {
          return prev;
        }
        const moved = moveItem(prev, index, nextIndex).map((day, order) => ({ ...day, order }));
        return moved;
      });
      setSelectedDayId(dayId);
    },
    []
  );

  const handleDuplicateDay = useCallback((dayId: string) => {
    setDays((prev) => {
      const index = prev.findIndex((day) => day.id === dayId);
      if (index < 0) {
        return prev;
      }
      const duplicated = cloneDay(prev[index], index + 1);
      duplicated.title = `${duplicated.title} 복사`;
      const next = [...prev];
      next.splice(index + 1, 0, duplicated);
      const ordered = next.map((day, order) => ({ ...day, order }));
      setSplitCount((count) => Math.min(7, Math.max(count, ordered.length)));
      setSelectedDayId(duplicated.id);
      return ordered;
    });
  }, []);

  const handleAdjustExercise = useCallback(
    (
      dayId: string,
      exerciseId: string,
      field: keyof Pick<ProgramExercise, 'sets' | 'reps' | 'restSeconds' | 'weightKg' | 'autoIncrementKg' | 'autoIncrementSeconds'>,
      value: number
    ) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          if (field === 'weightKg') {
            const weights = normalizeSetWeights(exercise).map(() => Math.max(0, Math.round(value * 10) / 10));
            return {
              ...exercise,
              weightKg: Math.max(0, Math.round(value * 10) / 10),
              setWeights: weights,
            };
          }
          if (field === 'autoIncrementKg' && (exercise.metricType ?? 'weight') === 'reps') {
            return {
              ...exercise,
              autoIncrementKg: Math.max(0, Math.round(value)),
            };
          }
          if (field === 'autoIncrementSeconds') {
            return {
              ...exercise,
              autoIncrementSeconds: Math.max(0, Math.round(value)),
            };
          }
          return {
            ...exercise,
            [field]: value,
          };
        }),
      }));
    },
    [updateDay]
  );

  const handleChangeMetricType = useCallback(
    (dayId: string, exerciseId: string, metricType: 'weight' | 'reps' | 'time') => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((exercise) =>
          exercise.id === exerciseId
            ? metricType === 'reps'
              ? {
                ...exercise,
                metricType,
                autoIncrementKg: normalizeRepsIncrementOnMetricChange(exercise.autoIncrementKg),
              }
              : metricType === 'weight'
                ? {
                  ...exercise,
                  metricType,
                  autoIncrementKg: normalizeWeightIncrementOnMetricChange(
                    exercise.autoIncrementKg,
                    settings.equipment.minPlateWeight
                  ),
                }
              : {
                ...exercise,
                metricType,
              }
            : exercise
        ),
      }));
    },
    [settings.equipment.minPlateWeight, updateDay]
  );

  const handleMoveExercise = useCallback(
    (dayId: string, exerciseId: string, direction: -1 | 1) => {
      updateDay(dayId, (day) => {
        const index = day.exercises.findIndex((exercise) => exercise.id === exerciseId);
        if (index < 0) {
          return day;
        }
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= day.exercises.length) {
          return day;
        }
        return {
          ...day,
          exercises: moveItem(day.exercises, index, nextIndex),
        };
      });
    },
    [updateDay]
  );

  const handleDuplicateExercise = useCallback(
    (dayId: string, exerciseId: string) => {
      let duplicateExerciseId: string | null = null;
      updateDay(dayId, (day) => {
        const index = day.exercises.findIndex((exercise) => exercise.id === exerciseId);
        if (index < 0) {
          return day;
        }
        const duplicate = cloneExercise(day.exercises[index]);
        duplicate.id = createId('exercise');
        duplicate.customId = duplicate.customId ? createId('custom') : duplicate.customId;
        duplicate.name = `${duplicate.name} 복사`;
        duplicateExerciseId = duplicate.id;
        return {
          ...day,
          exercises: moveItem([...day.exercises], index, index + 1).map((exercise, idx) =>
            idx === index + 1 ? duplicate : exercise
          ),
        };
      });
      if (duplicateExerciseId) {
        setExpandedExercises((prev) => ({
          ...prev,
          [duplicateExerciseId!]: true,
        }));
      }
    },
    [updateDay]
  );

  const handleRemoveExercise = useCallback(
    (dayId: string, exerciseId: string) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.filter((exercise) => exercise.id !== exerciseId),
      }));
      setExpandedExercises((prev) => {
        const next = { ...prev };
        delete next[exerciseId];
        return next;
      });
    },
    [updateDay]
  );

  const updateExercise = useCallback(
    (dayId: string, exerciseId: string, updater: (exercise: ProgramExercise) => ProgramExercise) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          return updater(exercise);
        }),
      }));
    },
    [updateDay]
  );

  const handleApplyOneRepMaxSuggestion = useCallback(
    (setWeights: number[]) => {
      if (!oneRepMaxTarget || setWeights.length === 0) {
        return;
      }
      const { dayId, exerciseId } = oneRepMaxTarget;
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        setWeights,
      }));
      setOneRepMaxTarget(null);
    },
    [oneRepMaxTarget, updateExercise]
  );

  const handleAddReference = useCallback(
    (dayId: string, exerciseId: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        referenceResources: [
          ...exercise.referenceResources,
          { id: createId('ref'), label: '', url: '' },
        ],
      }));
    },
    [updateExercise]
  );

  const handleUpdateReference = useCallback(
    (dayId: string, exerciseId: string, referenceId: string, patch: Partial<ExerciseReference>) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        referenceResources: exercise.referenceResources.map((reference) =>
          reference.id === referenceId ? { ...reference, ...patch } : reference
        ),
      }));
    },
    [updateExercise]
  );

  const handleRemoveReference = useCallback(
    (dayId: string, exerciseId: string, referenceId: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        referenceResources: exercise.referenceResources.filter((reference) => reference.id !== referenceId),
      }));
    },
    [updateExercise]
  );

  const handleUpdateOfflineNotes = useCallback(
    (dayId: string, exerciseId: string, notes: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        offlineNotes: notes,
      }));
    },
    [updateExercise]
  );

  const handleRenameExercise = useCallback(
    (dayId: string, exerciseId: string, nextName: string) => {
      updateExercise(dayId, exerciseId, (exercise) => ({
        ...exercise,
        name: nextName,
      }));
    },
    [updateExercise]
  );

  const handleStartRename = useCallback((exerciseId: string, currentName: string) => {
    setRenamingExerciseId(exerciseId);
    setRenamingValue(currentName);
  }, []);

  const handleCommitRename = useCallback(
    (dayId: string, exerciseId: string) => {
      const trimmed = renamingValue.trim();
      if (trimmed.length === 0) {
        Alert.alert('운동 이름', '이름은 비워둘 수 없습니다.');
        return;
      }
      handleRenameExercise(dayId, exerciseId, trimmed);
      setRenamingExerciseId(null);
      setRenamingValue('');
    },
    [handleRenameExercise, renamingValue]
  );

  const openPicker = useCallback((dayId: string) => {
    setTargetDayId(dayId);
    setPickerVisible(true);
    setCustomExerciseName('');
  }, []);

  const closePicker = useCallback(() => {
    setPickerVisible(false);
    setTargetDayId(null);
    setCustomExerciseName('');
  }, []);

  const appendExerciseToTarget = useCallback(
    (exercise: ProgramExercise) => {
      if (!targetDayId) {
        return;
      }
      updateDay(targetDayId, (day) => ({
        ...day,
        exercises: [...day.exercises, exercise],
      }));
      setExpandedExercises((prev) => ({
        ...prev,
        [exercise.id]: true,
      }));
      setSelectedDayId((current) => current ?? targetDayId);
      closePicker();
    },
    [closePicker, targetDayId, updateDay]
  );

  const handleSelectPreset = useCallback(
    (preset: PresetExercise) => {
      appendExerciseToTarget(createExerciseFromPreset(preset));
    },
    [appendExerciseToTarget]
  );

  const handleAddCustomExercise = useCallback(() => {
    const trimmed = customExerciseName.trim();
    if (!trimmed) {
      Alert.alert('운동 이름을 입력해주세요.');
      return;
    }
    appendExerciseToTarget(createCustomExercise(trimmed));
    setCustomExerciseName('');
  }, [appendExerciseToTarget, customExerciseName]);

  const handleAddSet = useCallback(
    (dayId: string, exerciseId: string) => {
      updateExercise(dayId, exerciseId, (exercise) => {
        if (exercise.sets >= 12) {
          return exercise;
        }
        const targets = normalizeSetTargets(exercise);
        const fallback = targets[targets.length - 1] ?? exercise.reps;
        const weights = normalizeSetWeights(exercise);
        const lastWeight = weights[weights.length - 1] ?? exercise.weightKg ?? 0;
        return {
          ...exercise,
          sets: exercise.sets + 1,
          setTargets: [...targets, fallback],
          setWeights: [...weights, lastWeight],
        };
      });
    },
    [updateExercise]
  );

  const handleRemoveSet = useCallback(
    (dayId: string, exerciseId: string) => {
      updateExercise(dayId, exerciseId, (exercise) => {
        if (exercise.sets <= 1) {
          return exercise;
        }
        const targets = normalizeSetTargets(exercise);
        targets.pop();
        const weights = normalizeSetWeights(exercise);
        if (weights.length > 0) {
          weights.pop();
        }
        return {
          ...exercise,
          sets: exercise.sets - 1,
          setTargets: targets,
          setWeights: weights,
        };
      });
    },
    [updateExercise]
  );

  const handleAdjustSetReps = useCallback(
    (dayId: string, exerciseId: string, setIndex: number, delta: number) => {
      updateExercise(dayId, exerciseId, (exercise) => {
        const targets = normalizeSetTargets(exercise);
        targets[setIndex] = clampByMetric(targets[setIndex] + delta, exercise.metricType ?? 'reps');
        return {
          ...exercise,
          setTargets: targets,
        };
      });
    },
    [updateExercise]
  );

  const handleAdjustAllReps = useCallback(
    (dayId: string, exerciseId: string, delta: number) => {
      updateExercise(dayId, exerciseId, (exercise) => {
        const nextBase = clampByMetric(exercise.reps + delta, exercise.metricType ?? 'reps');
        const targets = normalizeSetTargets(exercise).map((value) => clampByMetric(value + delta, exercise.metricType ?? 'reps'));
        return {
          ...exercise,
          reps: nextBase,
          setTargets: targets,
        };
      });
    },
    [updateExercise]
  );

  const handleAdjustAllWeight = useCallback(
    (dayId: string, exerciseId: string, delta: number, step: number) => {
      updateExercise(dayId, exerciseId, (exercise) => {
        const current = Number.isFinite(exercise.weightKg) ? exercise.weightKg ?? 0 : 0;
        const next = Math.max(0, roundToStep(current + delta * step, step || 0.5));
        const weights = normalizeSetWeights(exercise).map(() => next);
        return { ...exercise, weightKg: next, setWeights: weights };
      });
    },
    [updateExercise]
  );

  const handleTapSetCircle = useCallback(
    (dayId: string, exerciseId: string, setIndex: number) => {
      handleAdjustSetReps(dayId, exerciseId, setIndex, 1);
    },
    [handleAdjustSetReps]
  );

  const handleAdjustSetWeight = useCallback(
    (dayId: string, exerciseId: string, setIndex: number, nextWeight: number) => {
      updateDay(dayId, (day) => ({
        ...day,
        exercises: day.exercises.map((exercise) => {
          if (exercise.id !== exerciseId) return exercise;
          const weights = normalizeSetWeights(exercise);
          const weight = Math.max(0, Math.round(nextWeight * 10) / 10);
          weights[setIndex] = weight;
          return {
            ...exercise,
            setWeights: weights,
            weightKg: weight, // 대표값도 갱신
          };
        }),
      }));
    },
    [updateDay]
  );

  const openRepInput = useCallback(
    (dayId: string, exerciseId: string, scope: 'all' | number, currentValue: number) => {
      const day = days.find((d) => d.id === dayId);
      const ex = day?.exercises.find((e) => e.id === exerciseId);
      const isTime = ex?.metricType === 'time';

      if (isTime) {
        // "1:20:30" 또는 "5:00" 형태로 변환 (초 단위 제거)
        setRepInputValue(formatMetricValue(currentValue, 'time').replace('초', ''));
      } else {
        setRepInputValue(String(currentValue));
      }
      setRepInputTarget({ dayId, exerciseId, scope, kind: 'reps' });
    },
    [days]
  );

  const openWeightInput = useCallback(
    (dayId: string, exerciseId: string, currentValue: number) => {
      setRepInputValue(String(currentValue));
      setRepInputTarget({ dayId, exerciseId, scope: 'all', kind: 'weight' });
    },
    []
  );

  const closeRepInput = useCallback(() => {
    setRepInputTarget(null);
    setRepInputValue('');
  }, []);

  const handleRepInputModalShow = useCallback(() => {
    setTimeout(() => {
      repInputRef.current?.focus();
    }, 50);
  }, []);

  const handleConfirmRepInput = useCallback(() => {
    if (!repInputTarget) {
      return;
    }

    const metricType = targetExerciseForInput?.metricType ?? 'reps';
    let parsed: number | null = null;

    if (repInputTarget.kind === 'reps') {
      if (metricType === 'time') {
        parsed = parseTimeToSeconds(repInputValue);
      } else {
        parsed = Number.parseInt(repInputValue, 10);
      }
    } else {
      parsed = Number.parseFloat(repInputValue.replace(',', '.'));
    }

    if (parsed == null || !Number.isFinite(parsed) || parsed <= 0) {
      Alert.alert('유효한 값을 입력해주세요.');
      return;
    }

    const { dayId, exerciseId, scope, kind } = repInputTarget;

    if (kind === 'reps') {
      const sanitized = clampByMetric(metricType === 'time' ? parsed : Math.round(parsed), metricType);
      if (scope === 'all') {
        updateExercise(dayId, exerciseId, (exercise) => ({
          ...exercise,
          reps: sanitized,
          setTargets: Array.from({ length: exercise.sets }, () => sanitized),
        }));
      } else {
        updateExercise(dayId, exerciseId, (exercise) => {
          const targets = normalizeSetTargets(exercise);
          const sanitizedForIndividual = clampByMetric(metricType === 'time' ? parsed : Math.round(parsed), exercise.metricType ?? 'reps');
          targets[scope] = sanitizedForIndividual;
          return {
            ...exercise,
            setTargets: targets,
          };
        });
      }
    } else {
      updateExercise(dayId, exerciseId, (exercise) => {
        // 사용자가 직접 입력한 값은 증량 단위와 무관하게 그대로 반영(최대 두 자리 소수)
        const next = Math.max(0, Math.round(parsed! * 100) / 100);
        const weights = normalizeSetWeights(exercise).map(() => next);
        return { ...exercise, weightKg: next, setWeights: weights };
      });
    }

    closeRepInput();
  }, [
    closeRepInput,
    repInputTarget,
    repInputValue,
    updateExercise,
    targetExerciseForInput,
    settings.equipment.minPlateWeight,
  ]);

  const updateSettings = useCallback((updater: (prev: ProgramSettings) => ProgramSettings) => {
    setSettings((prev) => updater(cloneSettings(prev)));
  }, []);

  const selectedDay = useMemo(() => {
    if (!selectedDayId) {
      return null;
    }
    return days.find((day) => day.id === selectedDayId) ?? null;
  }, [days, selectedDayId]);

  const selectedDayIndex = useMemo(
    () => (selectedDay ? days.findIndex((day) => day.id === selectedDay.id) : -1),
    [days, selectedDay]
  );

  const toggleExerciseExpansion = useCallback((exerciseId: string) => {
    setExpandedExercises((prev) => {
      const current = prev[exerciseId] ?? true;
      return {
        ...prev,
        [exerciseId]: !current,
      };
    });
  }, []);

  const handleSaveProgram = useCallback(async () => {
    if (isSavingRef.current) {
      return;
    }
    isSavingRef.current = true;
    setIsSaving(true);

    const isNewProgram = !existingProgram;
    const sanitizedName = name.trim().length > 0 ? name.trim() : '새 운동 프로그램';
    const draft = {
      id: existingProgram?.id,
      name: sanitizedName,
      splitCount,
      days,
      settings,
    };
    let programIdForSync: string | null = existingProgram?.id ?? null;

    try {
      if (existingProgram) {
        updateProgram(existingProgram.id, (program) => ({
          ...program,
          name: sanitizedName,
          splitCount,
          days,
          settings,
        }));
      } else {
        const created = createProgram(draft);
        programIdForSync = created.id;
      }

      if (isNewProgram && !loadingPremium && !isActivePremium) {
        const result = await showInterstitial({ timeoutMs: 15000 });
        if (!result.shown) {
          console.warn('[Ads] Program save interstitial skipped', result);
        }
      }

      if (existingProgram) {
        Alert.alert('저장 완료', '프로그램이 업데이트됐어요.', [{ text: '확인', onPress: () => navigation.goBack() }], {
          cancelable: false,
        });
      } else {
        Alert.alert('저장 완료', '새 프로그램을 저장했어요.', [{ text: '확인', onPress: () => navigation.goBack() }], {
          cancelable: false,
        });
      }
    } finally {
      isSavingRef.current = false;
      setIsSaving(false);
    }

    // 프리미엄 유저인 경우에만 백그라운드에서 동기화 시도 (UI를 블로킹하지 않음)
    if (isActivePremium) {
      SyncService.syncProgramsIfPremium(
        programIdForSync ? [programIdForSync] : undefined
      ).catch(err => {
        console.warn('[ProgramEditor] Background sync error:', err);
      });
    }
  }, [
    createProgram,
    days,
    existingProgram,
    isActivePremium,
    loadingPremium,
    name,
    navigation,
    settings,
    showInterstitial,
    splitCount,
    updateProgram,
  ]);

  const handleDeleteProgram = useCallback(() => {
    if (!existingProgram) {
      return;
    }
    Alert.alert('프로그램 삭제', '정말로 이 프로그램을 삭제할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '삭제',
        style: 'destructive',
        onPress: () => {
          removeProgram(existingProgram.id);
          navigation.goBack();
        },
      },
    ]);
  }, [existingProgram, navigation, removeProgram]);

  const renderExerciseReferences = (
    dayId: string,
    exercise: ProgramExercise
  ): React.ReactElement | null => {
    return (
      <View style={styles.referenceSection}>
        <View style={styles.referenceHeader}>
          <Text style={styles.referenceLabel}>참고 링크</Text>
          <Pressable style={styles.referenceAddButton} onPress={() => handleAddReference(dayId, exercise.id)}>
            <Text style={styles.referenceAddText}>링크 추가</Text>
          </Pressable>
        </View>
        {exercise.referenceResources.length === 0 ? (
          <Text style={styles.referenceHelper}>운동 참고 영상이나 글 링크를 추가하세요.</Text>
        ) : (
          exercise.referenceResources.map((reference) => (
            <View key={reference.id} style={styles.referenceRow}>
              <TextInput
                style={styles.referenceInput}
                value={reference.label}
                placeholder="설명 (예: 기본 자세)"
                placeholderTextColor="#94A3B8"
                onChangeText={(text) => handleUpdateReference(dayId, exercise.id, reference.id, { label: text })}
              />
              <TextInput
                style={styles.referenceInput}
                value={reference.url}
                placeholder="https://..."
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                keyboardType={Platform.select({ ios: 'url', android: 'default' })}
                onChangeText={(text) => handleUpdateReference(dayId, exercise.id, reference.id, { url: text })}
              />
              <Pressable
                style={styles.referenceDelete}
                onPress={() => handleRemoveReference(dayId, exercise.id, reference.id)}
              >
                <Text style={styles.referenceDeleteText}>삭제</Text>
              </Pressable>
            </View>
          ))
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        {undoDay ? (
          <View style={styles.undoBanner}>
            <Text style={styles.undoBannerText}>{`${undoDay.day.title} 분할을 삭제했어요.`}</Text>
            <Pressable style={styles.undoButton} onPress={handleUndoRemoveDay}>
              <Text style={styles.undoButtonText}>되돌리기</Text>
            </Pressable>
          </View>
        ) : null}
        {isFiveThreeOneProgram ? (
          <FiveThreeOneProgramGuide
            protocol={existingProgram?.protocol?.kind === 'five-three-one' ? existingProgram.protocol : null}
            progress={fiveThreeOneProgress}
            onConfigure={() => setFiveThreeOneSetupVisible(true)}
          />
        ) : null}
        {isStrongLiftsProgram ? (
          <View style={styles.strongLiftsSetupCard}>
            <View style={styles.strongLiftsSetupCopy}>
              <Text style={styles.strongLiftsSetupTitle}>5×5 시작 중량</Text>
              <Text style={styles.strongLiftsSetupDescription}>SBD 1RM 하나로 시작 중량을 다시 계산하거나, 운동별 값만 직접 수정할 수 있어요.</Text>
            </View>
            <Pressable style={styles.strongLiftsSetupButton} onPress={() => setStrongLiftsSetupVisible(true)}>
              <Text style={styles.strongLiftsSetupButtonText}>5×5 1RM·시작 중량 설정</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={[styles.section, styles.sectionCompact]}>
          <View style={styles.sectionInlineHeader}>
            <Text style={styles.label}>프로그램 이름</Text>
            <Text style={styles.helperText}>예: 3분할 근력 강화 루틴</Text>
          </View>
          <TextInput
            placeholder="예: 3분할 근력 강화 루틴"
            placeholderTextColor="#6B7280"
            value={name}
            onChangeText={setName}
            style={styles.textInput}
          />
        </View>

        <View style={[styles.section, styles.sectionCompact, styles.splitSection]}>
          <View style={styles.splitHeaderRow}>
            <View style={styles.splitTitleColumn}>
              <Text style={styles.sectionTitle}>분할 구성</Text>
              <Text style={styles.helperText}>빠르게 탭을 전환하며 분할을 관리하세요.</Text>
            </View>
            <View style={styles.splitActions}>
              <Pressable
                style={[styles.splitActionButton, (days.length <= 1 || !selectedDay) && styles.splitActionDisabled]}
                onPress={() => selectedDay && handleRemoveDay(selectedDay.id)}
                disabled={days.length <= 1 || !selectedDay}
              >
                <Text style={styles.splitActionText}>- 분할</Text>
              </Pressable>
              <Pressable
                style={[styles.splitActionButton, days.length >= 7 && styles.splitActionDisabled]}
                onPress={handleAddNewDay}
                disabled={days.length >= 7}
              >
                <Text style={styles.splitActionText}>+ 분할</Text>
              </Pressable>
            </View>
          </View>
          <View style={styles.dayTabsGrid}>
            {days.map((day, index) => {
              const isActive = day.id === selectedDayId;
              return (
                <Pressable
                  key={day.id}
                  style={[styles.dayTabButton, isActive && styles.dayTabButtonActive]}
                  onPress={() => setSelectedDayId(day.id)}
                >
                  <Text style={[styles.dayTabLabel, isActive && styles.dayTabLabelActive]}>
                    {day.title.trim().length > 0 ? day.title : `Day ${index + 1}`}
                  </Text>
                  <Text style={[styles.dayTabMeta, isActive && styles.dayTabMetaActive]}>
                    {day.exercises.length}개 운동
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {selectedDay ? (
          <View style={styles.dayCard}>
            <View style={styles.dayHeader}>
              <TextInput
                value={selectedDay.title}
                onChangeText={(text) => handleChangeDayTitle(selectedDay.id, text)}
                style={styles.dayTitleInput}
              />
              <View style={styles.dayActions}>
                <Pressable
                  style={[styles.dayActionButton, selectedDayIndex <= 0 && styles.dayActionDisabled]}
                  onPress={() => handleMoveDay(selectedDay.id, -1)}
                  disabled={selectedDayIndex <= 0}
                >
                  <Text style={styles.dayActionText}>위로</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.dayActionButton,
                    selectedDayIndex === days.length - 1 && styles.dayActionDisabled,
                  ]}
                  onPress={() => handleMoveDay(selectedDay.id, 1)}
                  disabled={selectedDayIndex === days.length - 1}
                >
                  <Text style={styles.dayActionText}>아래로</Text>
                </Pressable>
                <Pressable style={styles.dayActionButton} onPress={() => handleDuplicateDay(selectedDay.id)}>
                  <Text style={styles.dayActionText}>복제</Text>
                </Pressable>
              </View>
            </View>

            <Pressable style={styles.addButton} onPress={() => openPicker(selectedDay.id)}>
              <Text style={styles.addButtonIcon}>＋</Text>
              <Text style={styles.addButtonText}>운동 추가</Text>
            </Pressable>

            {selectedDay.exercises.length === 0 ? (
              <View style={styles.emptyExercise}>
                <Text style={styles.emptyExerciseText}>운동을 추가해 일자별 루틴을 구성하세요.</Text>
              </View>
            ) : (
              selectedDay.exercises.map((exercise, exerciseIndex) => {
                const isExpanded = expandedExercises[exercise.id] ?? true;
                const metricType = exercise.metricType ?? 'weight';
                const isTmManagedExercise = isFiveThreeOneProgram && isFiveThreeOneMainLift(exercise.presetId);
                const setTargets = normalizeSetTargets(exercise);
                const uniformSet = setTargets.every((value) => value === setTargets[0]);
                const unitLabel = metricType === 'time' ? '' : '회';
                const repsSummary = uniformSet
                  ? formatMetricValue(setTargets[0], metricType) + unitLabel
                  : `${formatMetricValue(Math.min(...setTargets), metricType)}~${formatMetricValue(Math.max(...setTargets), metricType)}${unitLabel}`;
                const maxWeight = Math.max(0, Math.round((exercise.weightKg ?? 0) * 10) / 10);
                const needsFiveThreeOneAssistanceWeight =
                  isFiveThreeOneProgram && !isTmManagedExercise && metricType === 'weight' && maxWeight <= 0;
                const weightSummary =
                  isTmManagedExercise
                    ? 'TM 자동 계산'
                    : metricType === 'time'
                    ? '시간 운동'
                    : needsFiveThreeOneAssistanceWeight
                    ? '보조운동 시작 중량 설정 필요'
                    : `${maxWeight}kg 최고중량`;
                const summaryParts = [
                  `${exercise.sets}세트`,
                  repsSummary,
                  weightSummary,
                  `휴식 ${exercise.restSeconds}s`,
                ];
                const maxSetReached = exercise.sets >= 12;
                const minSetReached = exercise.sets <= 1;
                return (
                  <View key={exercise.id} style={styles.exerciseCard}>
                    <Pressable
                      style={styles.exerciseHeader}
                      onPress={() => toggleExerciseExpansion(exercise.id)}
                    >
                      <View style={styles.exerciseHeaderText}>
                        <ExerciseImage
                          source={getExerciseImageSource(
                            resolveExerciseImageKey({
                              imageKey: exercise.imageKey,
                              presetId: exercise.presetId,
                              customId: exercise.customId,
                            })
                          )}
                          presetId={exercise.presetId}
                          exerciseName={exercise.name}
                        />
                        <View style={styles.exerciseHeaderInfo}>
                          {renamingExerciseId === exercise.id ? (
                            <TextInput
                              style={styles.exerciseNameInputInline}
                              value={renamingValue}
                              onChangeText={setRenamingValue}
                              autoFocus
                              placeholder="운동 이름"
                              placeholderTextColor="#94A3B8"
                              onSubmitEditing={() => handleCommitRename(selectedDay.id, exercise.id)}
                              onBlur={() => {
                                if (!renamingValue.trim()) {
                                  setRenamingExerciseId(null);
                                  setRenamingValue('');
                                  return;
                                }
                                handleCommitRename(selectedDay.id, exercise.id);
                              }}
                            />
                          ) : (
                            <Pressable
                              onPress={(event) => {
                                event.stopPropagation();
                                handleStartRename(exercise.id, exercise.name);
                              }}
                            >
                              <Text style={styles.exerciseName}>{exercise.name}</Text>
                            </Pressable>
                          )}
                          <Text style={styles.exerciseSummary}>{summaryParts.join(' · ')}</Text>
                        </View>
                      </View>
                      <Text style={styles.exerciseToggle}>{isExpanded ? '−' : '+'}</Text>
                    </Pressable>

                    <View style={styles.exerciseQuickActions}>
                      <Pressable
                        style={[styles.quickActionButton, exerciseIndex === 0 && styles.quickActionDisabled]}
                        onPress={() => handleMoveExercise(selectedDay.id, exercise.id, -1)}
                        disabled={exerciseIndex === 0}
                      >
                        <Text style={styles.quickActionText}>위로</Text>
                      </Pressable>
                      <Pressable
                        style={[
                          styles.quickActionButton,
                          exerciseIndex === selectedDay.exercises.length - 1 && styles.quickActionDisabled,
                        ]}
                        onPress={() => handleMoveExercise(selectedDay.id, exercise.id, 1)}
                        disabled={exerciseIndex === selectedDay.exercises.length - 1}
                      >
                        <Text style={styles.quickActionText}>아래로</Text>
                      </Pressable>
                      <Pressable
                        style={styles.quickActionButton}
                        onPress={() => handleDuplicateExercise(selectedDay.id, exercise.id)}
                      >
                        <Text style={styles.quickActionText}>복제</Text>
                      </Pressable>
                      <Pressable
                        style={[styles.quickActionButton, styles.quickActionDanger]}
                        onPress={() => handleRemoveExercise(selectedDay.id, exercise.id)}
                      >
                        <Text style={styles.quickActionText}>삭제</Text>
                      </Pressable>
                    </View>

                    {isExpanded && (
                      <>
                        <View
                          style={[styles.metricSelectorRow, isTmManagedExercise && styles.tmManagedControl]}
                          pointerEvents={isTmManagedExercise ? 'none' : 'auto'}
                        >
                          <Text style={styles.sectionSubtitle}>기록 기준</Text>
                          <View style={styles.metricChipRow}>
                            {METRIC_OPTIONS.map((option) => {
                              const isActive = (exercise.metricType ?? 'weight') === option.value;
                              return (
                                <Pressable
                                  key={option.value}
                                  style={[styles.metricChip, isActive && styles.metricChipActive]}
                                  onPress={() =>
                                    handleChangeMetricType(selectedDay.id, exercise.id, option.value)
                                  }
                                >
                                  <Text
                                    style={[styles.metricChipText, isActive && styles.metricChipTextActive]}
                                  >
                                    {option.label}
                                  </Text>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                        {isTmManagedExercise ? (
                          <View style={styles.tmManagedNotice}>
                            <Text style={styles.tmManagedNoticeTitle}>TM 자동 관리</Text>
                            <Text style={styles.tmManagedNoticeCopy}>
                              세트·반복·중량은 Strength Cycle 주차와 TM으로 운동 시작 시 자동 계산됩니다. TM 설정에서만 변경하세요.
                            </Text>
                          </View>
                        ) : null}
                        <View
                          style={[styles.setSection, isTmManagedExercise && styles.tmManagedControl]}
                          pointerEvents={isTmManagedExercise ? 'none' : 'auto'}
                        >
                          <View style={styles.setSectionHeader}>
                            <View>
                              <Text style={styles.sectionSubtitle}>세트 설정</Text>
                              <Text style={styles.setSectionHelper}>
                                {metricType === 'time'
                                  ? '탭으로 +5초, 길게 눌러 직접 입력'
                                  : '탭으로 +1, 길게 눌러 직접 입력'}
                              </Text>
                            </View>
                            <View style={styles.inlineSetButtons}>
                              <Pressable
                                style={[styles.inlineSetButton, minSetReached && styles.setActionDisabled]}
                                onPress={() => handleRemoveSet(selectedDay.id, exercise.id)}
                                disabled={minSetReached}
                              >
                                <Text style={styles.inlineSetButtonText}>세트 -</Text>
                              </Pressable>
                              <Pressable
                                style={[styles.inlineSetButton, maxSetReached && styles.setActionDisabled]}
                                onPress={() => handleAddSet(selectedDay.id, exercise.id)}
                                disabled={maxSetReached}
                              >
                                <Text style={styles.inlineSetButtonText}>세트 +</Text>
                              </Pressable>
                            </View>
                          </View>
                          {/* 세트별 무게 입력은 각 세트 카드 하단에서 관리 */}
                          <View style={styles.setCirclesRow}>
                            {setTargets.map((value, circleIndex) => {
                              const setWeights = normalizeSetWeights(exercise);
                              const weightValue = setWeights[circleIndex] ?? exercise.weightKg ?? 0;
                              const isRowEnd =
                                ((circleIndex + 1) % setCircleLayout.columns === 0) ||
                                circleIndex === setTargets.length - 1;
                              return (
                                <View
                                  key={`${exercise.id}-set-${circleIndex}`}
                                  style={[
                                    styles.setCircleWrapper,
                                    {
                                      width: setCircleLayout.wrapperWidth,
                                      marginRight: isRowEnd ? 0 : setCircleLayout.gap,
                                      marginBottom: setCircleLayout.gap,
                                    },
                                  ]}
                                >
                                  <Pressable
                                    style={[styles.setAdjustButton, styles.setAdjustButtonPlus]}
                                    onPress={() => handleAdjustSetReps(selectedDay.id, exercise.id, circleIndex, 1)}
                                  >
                                    <Text style={styles.setAdjustButtonText}>＋</Text>
                                  </Pressable>
                                  <Pressable
                                    style={[
                                      styles.setCircle,
                                      {
                                        width: setCircleLayout.circleSize,
                                        height: setCircleLayout.circleSize,
                                        borderRadius: setCircleLayout.circleSize / 2,
                                      },
                                    ]}
                                    onPress={() => handleTapSetCircle(selectedDay.id, exercise.id, circleIndex)}
                                    onLongPress={() =>
                                      openRepInput(selectedDay.id, exercise.id, circleIndex, value)
                                    }
                                    delayLongPress={250}
                                    hitSlop={10}
                                  >
                                    <Text
                                      style={[
                                        styles.setCircleValue,
                                        {
                                          // 한 시간이 넘는 경우(7자 이상) 대응을 위해 폰트 크기 동적 조절
                                          fontSize: formatMetricValue(value, metricType).length >= 6 ? 12 : 16,
                                        }
                                      ]}
                                    >
                                      {formatMetricValue(value, metricType)}
                                    </Text>
                                  </Pressable>
                                  <Pressable
                                    style={[styles.setAdjustButton, styles.setAdjustButtonMinus]}
                                    onPress={() => handleAdjustSetReps(selectedDay.id, exercise.id, circleIndex, -1)}
                                  >
                                    <Text style={styles.setAdjustButtonText}>−</Text>
                                  </Pressable>
                                  <Text style={styles.setCircleLabel}>{circleIndex + 1}세트</Text>
                                  <TextInput
                                    style={styles.setCircleWeightInput}
                                    keyboardType="decimal-pad"
                                    value={
                                      setWeightInputs[buildSetWeightKey(exercise.id, circleIndex)] ??
                                      formatWeightInput(weightValue)
                                    }
                                    onFocus={() => {
                                      const key = buildSetWeightKey(exercise.id, circleIndex);
                                      setSetWeightInputs((prev) => ({
                                        ...prev,
                                        [key]: formatWeightInput(weightValue),
                                      }));
                                    }}
                                    onBlur={() => {
                                      const key = buildSetWeightKey(exercise.id, circleIndex);
                                      setSetWeightInputs((prev) => {
                                        const next = { ...prev };
                                        delete next[key];
                                        return next;
                                      });
                                      const pending = parseSetWeightInput(
                                        setWeightInputs[key] ?? formatWeightInput(weightValue)
                                      );
                                      if (pending !== null) {
                                        handleAdjustSetWeight(
                                          selectedDay.id,
                                          exercise.id,
                                          circleIndex,
                                          pending
                                        );
                                      }
                                    }}
                                    onChangeText={(text) => {
                                      const key = buildSetWeightKey(exercise.id, circleIndex);
                                      setSetWeightInputs((prev) => ({ ...prev, [key]: text }));
                                      const parsed = parseSetWeightInput(text);
                                      if (parsed !== null) {
                                        handleAdjustSetWeight(
                                          selectedDay.id,
                                          exercise.id,
                                          circleIndex,
                                          parsed
                                        );
                                      }
                                    }}
                                    selectTextOnFocus
                                    placeholder="무게"
                                    placeholderTextColor="#5B6B80"
                                  />
                                </View>
                              );
                            })}
                          </View>
                          <View style={styles.setActionsContainer}>
                            <View style={styles.bulkModeChips}>
                              {(['reps', 'weight'] as const).map((mode) => {
                                const isActive = (bulkAdjustMode[exercise.id] ?? 'reps') === mode;
                                return (
                                  <Pressable
                                    key={mode}
                                    style={[styles.bulkModeChip, isActive && styles.bulkModeChipActive]}
                                    onPress={() =>
                                      setBulkAdjustMode((prev) => ({ ...prev, [exercise.id]: mode }))
                                    }
                                  >
                                    <Text
                                      style={[
                                        styles.bulkModeChipText,
                                        isActive && styles.bulkModeChipTextActive,
                                      ]}
                                    >
                                      {mode === 'reps' ? '횟수' : '무게'}
                                    </Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                            <View style={styles.setActionsRow}>
                              <Pressable
                                style={styles.setActionButton}
                                onPress={() => {
                                  const mode = bulkAdjustMode[exercise.id] ?? 'reps';
                                  if (mode === 'reps') {
                                    handleAdjustAllReps(selectedDay.id, exercise.id, -1);
                                  } else {
                                    const step = exercise.autoIncrementKg ?? settings.equipment.minPlateWeight ?? 0.5;
                                    handleAdjustAllWeight(selectedDay.id, exercise.id, -1, step);
                                  }
                                }}
                              >
                                <Text style={styles.setActionButtonText}>전체 -1</Text>
                              </Pressable>
                              <Pressable
                                style={styles.setActionButton}
                                onPress={() => {
                                  const mode = bulkAdjustMode[exercise.id] ?? 'reps';
                                  if (mode === 'reps') {
                                    openRepInput(selectedDay.id, exercise.id, 'all', exercise.reps);
                                  } else {
                                    openWeightInput(selectedDay.id, exercise.id, exercise.weightKg ?? 0);
                                  }
                                }}
                              >
                                <Text style={styles.setActionButtonText}>전체 입력</Text>
                              </Pressable>
                              <Pressable
                                style={styles.setActionButton}
                                onPress={() => {
                                  const mode = bulkAdjustMode[exercise.id] ?? 'reps';
                                  if (mode === 'reps') {
                                    handleAdjustAllReps(selectedDay.id, exercise.id, 1);
                                  } else {
                                    const step = exercise.autoIncrementKg ?? settings.equipment.minPlateWeight ?? 0.5;
                                    handleAdjustAllWeight(selectedDay.id, exercise.id, 1, step);
                                  }
                                }}
                              >
                                <Text style={styles.setActionButtonText}>전체 +1</Text>
                              </Pressable>
                            </View>
                            {metricType === 'weight' ? (
                              <Pressable
                                style={styles.oneRepMaxButton}
                                onPress={() => setOneRepMaxTarget({ dayId: selectedDay.id, exerciseId: exercise.id })}
                              >
                                <Text style={styles.oneRepMaxButtonText}>1RM로 제안</Text>
                              </Pressable>
                            ) : null}
                          </View>
                        </View>
                        <View style={styles.exerciseControlsRow}>
                          <View style={styles.inlineControl}>
                            <Text style={styles.inlineControlLabel}>휴식(초)</Text>
                            <View style={styles.inlineControlRow}>
                              <Pressable
                                style={styles.inlineSmallButton}
                                onPress={() =>
                                  handleAdjustExercise(
                                    selectedDay.id,
                                    exercise.id,
                                    'restSeconds',
                                    Math.max(0, Math.round(exercise.restSeconds - 5))
                                  )
                                }
                              >
                                <Text style={styles.inlineSmallButtonText}>-</Text>
                              </Pressable>
                              <TextInput
                                style={styles.inlineControlInput}
                                keyboardType="number-pad"
                                value={String(exercise.restSeconds)}
                                onChangeText={(text) => {
                                  const parsed = Number.parseInt(text, 10);
                                  if (Number.isFinite(parsed) && parsed >= 0) {
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'restSeconds',
                                      Math.max(0, parsed)
                                    );
                                  }
                                }}
                                selectTextOnFocus
                              />
                              <Pressable
                                style={styles.inlineSmallButton}
                                onPress={() =>
                                  handleAdjustExercise(
                                    selectedDay.id,
                                    exercise.id,
                                    'restSeconds',
                                    Math.max(0, Math.round(exercise.restSeconds + 5))
                                  )
                                }
                              >
                                <Text style={styles.inlineSmallButtonText}>+</Text>
                              </Pressable>
                            </View>
                          </View>
                          <View
                            style={[styles.inlineControl, isTmManagedExercise && styles.tmManagedControl]}
                            pointerEvents={isTmManagedExercise ? 'none' : 'auto'}
                          >
                            <Text style={styles.inlineControlLabel}>
                              {metricType === 'time' ? '증가 시간(초)' : '증량/증가'}
                            </Text>
                            <View style={styles.inlineControlRow}>
                              <Pressable
                                style={styles.inlineSmallButton}
                                onPress={() => {
                                  if (metricType === 'time') {
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'autoIncrementSeconds',
                                      Math.max(0, (exercise.autoIncrementSeconds ?? 0) - 1)
                                    );
                                  } else {
                                    const step = metricType === 'reps' ? 1 : settings.equipment.minPlateWeight ?? 0.5;
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'autoIncrementKg',
                                      Math.max(
                                        0,
                                        roundToStep((exercise.autoIncrementKg ?? 0) - step, step || 0.5)
                                      )
                                    );
                                  }
                                }}
                              >
                                <Text style={styles.inlineSmallButtonText}>-</Text>
                              </Pressable>
                              <TextInput
                                style={styles.inlineControlInput}
                                keyboardType="decimal-pad"
                                value={
                                  metricType === 'time'
                                    ? String(exercise.autoIncrementSeconds ?? 0)
                                    : String(exercise.autoIncrementKg ?? 0)
                                }
                                onChangeText={(text) => {
                                  const parsed = Number.parseFloat(text.replace(',', '.'));
                                  if (!Number.isFinite(parsed) || parsed < 0) return;
                                  if (metricType === 'time') {
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'autoIncrementSeconds',
                                      Math.max(0, Math.round(parsed))
                                    );
                                  } else {
                                    const step = metricType === 'reps' ? 1 : settings.equipment.minPlateWeight ?? 0.5;
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'autoIncrementKg',
                                      Math.max(0, roundToStep(parsed, step || 0.5))
                                    );
                                  }
                                }}
                                selectTextOnFocus
                              />
                              <Pressable
                                style={styles.inlineSmallButton}
                                onPress={() => {
                                  if (metricType === 'time') {
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'autoIncrementSeconds',
                                      Math.max(0, (exercise.autoIncrementSeconds ?? 0) + 1)
                                    );
                                  } else {
                                    const step = metricType === 'reps' ? 1 : settings.equipment.minPlateWeight ?? 0.5;
                                    handleAdjustExercise(
                                      selectedDay.id,
                                      exercise.id,
                                      'autoIncrementKg',
                                      Math.max(
                                        0,
                                        roundToStep((exercise.autoIncrementKg ?? 0) + step, step || 0.5)
                                      )
                                    );
                                  }
                                }}
                              >
                                <Text style={styles.inlineSmallButtonText}>+</Text>
                              </Pressable>
                            </View>
                          </View>
                        </View>
                        {exercise.notes ? <Text style={styles.exerciseNotes}>{exercise.notes}</Text> : null}
                        <View style={styles.offlineNotesSection}>
                          <Text style={styles.referenceLabel}>오프라인 노트</Text>
                          <TextInput
                            style={styles.offlineNotesInput}
                            value={exercise.offlineNotes ?? ''}
                            placeholder="운동 팁, 개인 메모 등을 기록하세요."
                            placeholderTextColor="#94A3B8"
                            multiline
                            onChangeText={(text) => handleUpdateOfflineNotes(selectedDay.id, exercise.id, text)}
                          />
                        </View>
                        {renderExerciseReferences(selectedDay.id, exercise)}
                      </>
                    )}
                  </View>
                );
              })
            )}
          </View>
        ) : (
          <View style={styles.emptyDayContainer}>
            <Text style={styles.emptyExerciseText}>분할을 추가하면 일자별 루틴을 구성할 수 있습니다.</Text>
          </View>
        )}

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>장비 설정</Text>
          <View style={styles.equipmentRow}>
            <NumericStepper
              label="바벨 무게(kg)"
              value={settings.equipment.barbellWeight}
              min={0}
              step={BARBELL_WEIGHT_STEP_KG}
              orientation="vertical"
              size="compact"
              editable
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  equipment: {
                    ...prev.equipment,
                    barbellWeight: Math.max(0, roundToStep(value, BARBELL_WEIGHT_STEP_KG)),
                  },
                }))
              }
            />
            <NumericStepper
              label="최소 원판 무게(kg)"
              value={settings.equipment.minPlateWeight ?? 0.5}
              min={0.25}
              step={0.25}
              orientation="vertical"
              size="compact"
              editable
              onChange={(value) => {
                const rounded = Math.max(0.25, Math.round(value * 100) / 100);
                updateSettings((prev) => ({
                  ...prev,
                  equipment: {
                    ...prev.equipment,
                    minPlateWeight: rounded,
                  },
                }));
              }}
            />
          </View>
          <View style={styles.presetDropdownRow}>
            <View style={{ flex: 1 }}>
              <Pressable
                style={styles.presetDropdown}
                onPress={() => {
                  setBarbellPresetOpen((prev) => !prev);
                  setMinPlatePresetOpen(false);
                }}
              >
                <Text style={styles.presetDropdownLabel}>바벨 무게 프리셋</Text>
                <Text style={styles.presetDropdownValue}>{settings.equipment.barbellWeight}kg ▾</Text>
              </Pressable>
              {barbellPresetOpen ? (
                <View style={styles.presetMenu}>
                  {[20, 15.5, 10, 7.5].map((preset) => (
                    <Pressable
                      key={preset}
                      style={styles.presetMenuItem}
                      onPress={() => {
                        updateSettings((prev) => ({
                          ...prev,
                          equipment: { ...prev.equipment, barbellWeight: preset },
                        }));
                        setBarbellPresetOpen(false);
                      }}
                    >
                      <Text style={styles.presetMenuItemText}>{preset}kg</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <Pressable
                style={styles.presetDropdown}
                onPress={() => {
                  setMinPlatePresetOpen((prev) => !prev);
                  setBarbellPresetOpen(false);
                }}
              >
                <Text style={styles.presetDropdownLabel}>최소 원판 프리셋</Text>
                <Text style={styles.presetDropdownValue}>{settings.equipment.minPlateWeight ?? 0.5}kg ▾</Text>
              </Pressable>
              {minPlatePresetOpen ? (
                <View style={styles.presetMenu}>
                  {[0.25, 0.5, 1, 1.25, 2.5].map((preset) => (
                    <Pressable
                      key={preset}
                      style={styles.presetMenuItem}
                      onPress={() => {
                        updateSettings((prev) => ({
                          ...prev,
                          equipment: { ...prev.equipment, minPlateWeight: preset },
                        }));
                        setMinPlatePresetOpen(false);
                      }}
                    >
                      <Text style={styles.presetMenuItemText}>{preset}kg</Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          </View>
          <Text style={styles.helperText}>
            원판 계산기에 사용될 바벨의 무게를 설정합니다.
          </Text>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>휴식 타이머</Text>
          <ToggleRow
            label="세트 완료 시 자동 시작"
            value={settings.rest.autoStart}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                rest: { ...prev.rest, autoStart: value },
              }))
            }
          />
          <ToggleRow
            label="백그라운드 알림 허용"
            description="앱이 백그라운드에 있어도 타이머 종료를 알림으로 알려줍니다."
            value={settings.rest.backgroundNotifications}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                rest: { ...prev.rest, backgroundNotifications: value },
              }))
            }
          />
          <NumericStepper
            label="기본 휴식 시간(초)"
            value={settings.rest.defaultSeconds}
            min={15}
            step={15}
            helperText={`약 ${formatRestDuration(settings.rest.defaultSeconds)}`}
            orientation="vertical"
            size="compact"
            onChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                rest: { ...prev.rest, defaultSeconds: Math.max(15, Math.round(value / 15) * 15) },
              }))
            }
          />
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>한손 모드</Text>
          <ToggleRow
            label="한손 조작 우선"
            description="큰 버튼과 한손 친화 배치를 유지합니다."
            value={settings.oneHand.enabled}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                oneHand: { ...prev.oneHand, enabled: value },
              }))
            }
          />
          <View style={styles.subSection}>
            <Text style={styles.subSectionLabel}>주 사용 손</Text>
            <OptionPills
              value={settings.oneHand.primaryHand}
              onChange={(value) =>
                updateSettings((prev) => ({
                  ...prev,
                  oneHand: { ...prev.oneHand, primaryHand: value as ProgramSettings['oneHand']['primaryHand'] },
                }))
              }
              options={[
                { value: 'left', label: '왼손' },
                { value: 'right', label: '오른손' },
              ]}
            />
          </View>
        </View>

        <View style={styles.settingsCard}>
          <Text style={styles.sectionTitle}>자동 증량</Text>
          <ToggleRow
            label="목표 달성 시 자동 증량"
            description="운동 성공 시 다음 세션 무게를 자동으로 증가시킵니다."
            value={settings.autoProgressionEnabled}
            onValueChange={(value) =>
              updateSettings((prev) => ({
                ...prev,
                autoProgressionEnabled: value,
              }))
            }
          />
          <Text style={styles.helperText}>
            각 운동 카드에서 증량(kg)을 설정하면 성공 시 지정된 무게만큼 자동으로 늘어납니다.
          </Text>
        </View>

        {existingProgram ? (
          <View style={styles.dangerCard}>
            <Text style={styles.dangerTitle}>프로그램 삭제</Text>
            <Text style={styles.helperText}>실수로 누르지 않도록 별도 영역으로 이동했습니다.</Text>
            <Pressable style={styles.dangerButton} onPress={handleDeleteProgram}>
              <Text style={styles.dangerButtonText}>프로그램 완전히 삭제하기</Text>
            </Pressable>
          </View>
        ) : null}

      </ScrollView>

      <View style={styles.actionBar}>
        <Pressable
          style={[styles.primaryButton, isSaving ? styles.primaryButtonDisabled : null]}
          onPress={handleSaveProgram}
          disabled={isSaving}
        >
          {isSaving ? (
            <View style={styles.primaryButtonLoading}>
              <ActivityIndicator color="#FFFFFF" />
              <Text style={[styles.primaryButtonText, styles.primaryButtonLoadingText]}>저장 중...</Text>
            </View>
          ) : (
            <Text style={styles.primaryButtonText}>
              {existingProgram ? '프로그램 업데이트' : '프로그램 저장'}
            </Text>
          )}
        </Pressable>
      </View>

      <Modal visible={pickerVisible} animationType="slide" transparent onRequestClose={closePicker}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>운동 선택</Text>
              <Pressable onPress={closePicker}>
                <Text style={styles.modalClose}>닫기</Text>
              </Pressable>
            </View>
            <Text style={styles.modalHelper}>기본 제공 운동을 선택하거나 직접 입력할 수 있어요.</Text>
            <FlatList
              data={presetCatalog}
              keyExtractor={(item) => item.id}
              style={styles.presetList}
              renderItem={({ item }) => {
                const imageSource = getExerciseImageSource(resolveImageKeyFromPreset(item.id));
                return (
                  <Pressable style={styles.presetItem} onPress={() => handleSelectPreset(item)}>
                    <View style={styles.presetInfo}>
                      <ExerciseImage source={imageSource} presetId={item.id} exerciseName={item.name} />
                      <View style={styles.presetCopy}>
                        <Text style={styles.presetName}>{item.name}</Text>
                        <Text style={styles.presetMeta}>
                          {item.primaryMuscle} · {item.equipment}
                        </Text>
                      </View>
                    </View>
                    <Text style={styles.presetSelect}>선택</Text>
                  </Pressable>
                );
              }}
            />

            <View style={styles.customExerciseSection}>
              <Text style={styles.label}>직접 입력</Text>
              <TextInput
                placeholder="예: 덤벨 불가리안 스플릿 스쿼트"
                placeholderTextColor="#6B7280"
                value={customExerciseName}
                onChangeText={setCustomExerciseName}
                style={styles.textInput}
              />
              <Pressable style={styles.addButton} onPress={handleAddCustomExercise}>
                <Text style={styles.addButtonText}>사용자 운동 추가</Text>
              </Pressable>
              <Text style={styles.modalHint}>
                기본 운동을 선택한 뒤 카드에서 이름을 수정하면 프론트/인클라인 같은 파생 동작도 쉽게 만들 수 있어요.
              </Text>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!repInputTarget}
        transparent
        animationType="fade"
        onRequestClose={closeRepInput}
        onShow={handleRepInputModalShow}
      >
        <Pressable style={styles.repModalBackdrop} onPress={closeRepInput}>
          <Pressable style={styles.repModalContent} onPress={(event) => event.stopPropagation()}>
            <Text style={styles.repModalTitle}>
              {repInputTarget?.kind === 'weight'
                ? '무게 입력'
                : targetExerciseForInput?.metricType === 'time'
                  ? '시간 입력'
                  : '반복 횟수 입력'}
            </Text>
            <TextInput
              style={styles.repModalInput}
              value={repInputValue}
              onChangeText={setRepInputValue}
              ref={repInputRef}
              keyboardType={
                repInputTarget?.kind === 'weight'
                  ? 'decimal-pad'
                  : targetExerciseForInput?.metricType === 'time'
                    ? 'default'
                    : 'number-pad'
              }
              returnKeyType="done"
              autoFocus
              selectTextOnFocus
              placeholder={
                repInputTarget?.kind === 'weight'
                  ? '예: 55.5'
                  : targetExerciseForInput?.metricType === 'time'
                    ? '예: 1:20:00 또는 300'
                    : '예: 12'
              }
              placeholderTextColor="#6B7280"
              onSubmitEditing={handleConfirmRepInput}
            />
            <View style={styles.repModalActions}>
              <Pressable style={styles.repModalButton} onPress={closeRepInput}>
                <Text style={styles.repModalButtonText}>취소</Text>
              </Pressable>
              <Pressable
                style={[styles.repModalButton, styles.repModalButtonPrimary]}
                onPress={handleConfirmRepInput}
              >
                <Text style={styles.repModalButtonText}>확인</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <OneRepMaxSuggestModal
        exercise={oneRepMaxExercise}
        minPlateWeight={settings.equipment.minPlateWeight}
        onApply={handleApplyOneRepMaxSuggestion}
        onDismiss={() => setOneRepMaxTarget(null)}
      />
      <FiveThreeOneSetupModal
        visible={fiveThreeOneSetupVisible}
        protocol={existingProgram?.protocol?.kind === 'five-three-one' ? existingProgram.protocol : null}
        equipment={settings.equipment}
        onSave={saveFiveThreeOneTrainingMax}
        onClose={() => setFiveThreeOneSetupVisible(false)}
      />
      <StrongLiftsSetupModal
        visible={strongLiftsSetupVisible}
        protocol={existingProgram?.protocol?.kind === 'stronglifts-5x5' ? existingProgram.protocol : null}
        onSave={saveStrongLiftsStartingWeights}
        onClose={() => setStrongLiftsSetupVisible(false)}
      />
    </SafeAreaView >
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#02060F',
  },
  content: {
    padding: 20,
    paddingBottom: 160,
    gap: 16,
  },
  undoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#132842',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#1E3453',
  },
  undoBannerText: {
    color: '#E2E8F0',
    fontSize: 13,
    flex: 1,
  },
  undoButton: {
    marginLeft: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#FF6B35',
  },
  undoButtonText: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '700',
  },
  section: {
    backgroundColor: '#0B1424',
    padding: 18,
    borderRadius: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: '#131F33',
  },
  sectionCompact: {
    paddingVertical: 14,
    gap: 8,
  },
  sectionInlineHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  splitSection: {
    gap: 8,
  },
  splitHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  splitTitleColumn: {
    flex: 1,
  },
  splitActions: {
    flexDirection: 'row',
    gap: 8,
    marginLeft: 12,
  },
  splitActionButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#334155',
    backgroundColor: '#111F36',
  },
  splitActionText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '600',
  },
  splitActionDisabled: {
    opacity: 0.35,
  },
  sectionTitle: {
    color: '#F8FAFC',
    fontSize: 18,
    fontWeight: '700',
  },
  sectionSubtitle: {
    color: '#E2E8F0',
    fontSize: 15,
    fontWeight: '600',
  },
  strongLiftsSetupCard: {
    backgroundColor: '#10233D',
    borderWidth: 1,
    borderColor: '#1D4E89',
    borderRadius: 16,
    padding: 16,
    gap: 12,
  },
  strongLiftsSetupCopy: { gap: 4 },
  strongLiftsSetupTitle: { color: '#DBEAFE', fontSize: 15, fontWeight: '800' },
  strongLiftsSetupDescription: { color: '#BFDBFE', fontSize: 12, lineHeight: 18 },
  strongLiftsSetupButton: { alignItems: 'center', borderRadius: 11, backgroundColor: '#2563EB', paddingVertical: 11 },
  strongLiftsSetupButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  label: {
    color: '#E5E7EB',
    fontSize: 14,
  },
  helperText: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 4,
  },
  dangerCard: {
    backgroundColor: '#1F2937',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#B91C1C44',
    marginTop: 12,
  },
  dangerTitle: {
    color: '#FCA5A5',
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 8,
  },
  dangerButton: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#DC2626',
    backgroundColor: '#7F1D1D',
    alignItems: 'center',
  },
  dangerButtonText: {
    color: '#FEE2E2',
    fontSize: 14,
    fontWeight: '700',
  },
  barbellPresetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
  },
  equipmentRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  barbellPresetButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B1220',
  },
  barbellPresetButtonActive: {
    borderColor: '#3B82F6',
    backgroundColor: 'rgba(59,130,246,0.12)',
  },
  barbellPresetText: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '600',
  },
  barbellPresetTextActive: {
    color: '#BFDBFE',
  },
  presetDropdownRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 10,
  },
  presetDropdown: {
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B1220',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
  },
  presetDropdownLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 4,
  },
  presetDropdownValue: {
    color: '#E5E7EB',
    fontSize: 14,
    fontWeight: '700',
  },
  presetMenu: {
    marginTop: 6,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B1220',
    borderRadius: 12,
    overflow: 'hidden',
  },
  presetMenuItem: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#111827',
  },
  presetMenuItemText: {
    color: '#E5E7EB',
    fontSize: 14,
  },
  textInput: {
    backgroundColor: '#0E1B33',
    color: '#F9FAFB',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    borderWidth: 1,
    borderColor: '#1E2B44',
  },
  dayTabsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    columnGap: 6,
    rowGap: 6,
    marginTop: 6,
  },
  dayTabButton: {
    backgroundColor: '#0D1B2E',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2D44',
    alignItems: 'center',
    flexBasis: '23%',
    maxWidth: '23%',
  },
  dayTabButtonActive: {
    backgroundColor: '#FF6B35',
    borderColor: '#FF6B35',
  },
  dayTabLabel: {
    color: '#CBD5F5',
    fontSize: 13,
    fontWeight: '600',
  },
  dayTabLabelActive: {
    color: '#FFFFFF',
  },
  dayTabMeta: {
    color: '#8895AF',
    fontSize: 11,
    marginTop: 2,
  },
  dayTabMetaActive: {
    color: '#FFE5D6',
  },
  dayCard: {
    backgroundColor: '#0C1527',
    padding: 18,
    borderRadius: 18,
    gap: 16,
    borderWidth: 1,
    borderColor: '#172541',
  },
  dayHeader: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  dayActions: {
    flexDirection: 'row',
    gap: 8,
  },
  dayActionButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#142136',
  },
  dayActionDanger: {
    backgroundColor: '#2C1A1A',
  },
  dayActionDisabled: {
    opacity: 0.35,
  },
  dayActionText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  dayActionTextDanger: {
    color: '#FCA5A5',
  },
  dayTitleInput: {
    flex: 1,
    minWidth: 140,
    backgroundColor: '#101B32',
    color: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 16,
    fontWeight: '600',
    borderWidth: 1,
    borderColor: '#1C2B47',
  },
  dayStatsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#101B2F',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1B2944',
  },
  dayStatsItem: {
    flex: 1,
    alignItems: 'center',
  },
  dayStatsLabel: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  dayStatsValue: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  dayStatsDivider: {
    width: 1,
    height: '60%',
    backgroundColor: '#1F2937',
  },
  addButton: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#FF6B35',
    paddingVertical: 12,
    gap: 6,
  },
  addButtonIcon: {
    color: '#FF6B35',
    fontSize: 16,
    fontWeight: '700',
  },
  addButtonText: {
    color: '#FFEDD5',
    fontSize: 14,
    fontWeight: '600',
  },
  emptyExercise: {
    padding: 16,
    backgroundColor: '#101B31',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1B2843',
  },
  emptyExerciseText: {
    color: '#9CA3AF',
    fontSize: 13,
    textAlign: 'center',
  },
  emptyDayContainer: {
    backgroundColor: '#0C1527',
    padding: 24,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#172541',
  },
  exerciseCard: {
    backgroundColor: '#0C182A',
    borderRadius: 14,
    padding: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: '#1B2A44',
  },
  exerciseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  exerciseHeaderText: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  exerciseHeaderInfo: {
    flex: 1,
  },
  exerciseName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  exerciseSummary: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 4,
  },
  exerciseToggle: {
    color: '#FF6B35',
    fontSize: 20,
    fontWeight: '600',
  },
  exerciseNameInputInline: {
    backgroundColor: '#0E1B33',
    color: '#F8FAFC',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: '#1F2D44',
    fontSize: 16,
    fontWeight: '600',
  },
  exerciseQuickActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickActionButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#141F32',
  },
  quickActionDisabled: {
    opacity: 0.35,
  },
  quickActionDanger: {
    backgroundColor: '#341818',
  },
  quickActionText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '500',
  },
  setSection: {
    gap: 12,
  },
  tmManagedControl: {
    opacity: 0.38,
  },
  tmManagedNotice: {
    backgroundColor: '#12314D',
    borderColor: '#2563EB',
    borderRadius: 10,
    borderWidth: 1,
    gap: 3,
    padding: 12,
  },
  tmManagedNoticeTitle: {
    color: '#BFDBFE',
    fontSize: 13,
    fontWeight: '800',
  },
  tmManagedNoticeCopy: {
    color: '#DBEAFE',
    fontSize: 12,
    lineHeight: 18,
  },
  setSectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  inlineSetButtons: {
    flexDirection: 'row',
    gap: 8,
  },
  inlineSetButton: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#243554',
    backgroundColor: '#0A172A',
  },
  inlineSetButtonText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  setSectionHelper: {
    color: '#94A3B8',
    fontSize: 12,
  },
  setRowShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  setCirclesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
  },
  setCircleWrapper: {
    alignItems: 'center',
    gap: 6,
  },
  setCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#101F36',
    borderWidth: 1,
    borderColor: '#1C3558',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000000',
    shadowOpacity: 0.25,
    shadowOffset: { width: 0, height: 8 },
    shadowRadius: 12,
    elevation: 4,
  },
  setCircleValue: {
    color: '#F0F9FF',
    fontSize: 16,
    fontWeight: '700',
  },
  setCircleLabel: {
    color: '#94A3B8',
    fontSize: 11,
  },
  setCircleWeightInput: {
    marginTop: 4,
    width: 52,
    paddingHorizontal: 5,
    paddingVertical: 4,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2B40',
    backgroundColor: '#0C1424',
    color: '#E5E7EB',
    textAlign: 'center',
    fontWeight: '600',
    fontSize: 12,
  },
  setCircleWeightText: {
    color: '#E5E7EB',
    fontSize: 11,
    fontWeight: '700',
  },
  setRailButton: {
    paddingHorizontal: 10,
    paddingVertical: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#243554',
    backgroundColor: '#0A172A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  setRailButtonText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  setAdjustButton: {
    width: 32,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#1E2F4B',
  },
  setAdjustButtonPlus: {
    backgroundColor: '#10233F',
  },
  setAdjustButtonMinus: {
    backgroundColor: '#2B1A1A',
  },
  setAdjustButtonText: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
  setActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    alignItems: 'center',
  },
  setActionsContainer: {
    marginTop: 12,
    gap: 6,
  },
  setActionButton: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#243554',
    backgroundColor: '#111F36',
  },
  setActionButtonText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  oneRepMaxButton: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#7C3AED',
    backgroundColor: 'rgba(124, 58, 237, 0.15)',
  },
  oneRepMaxButtonText: {
    color: '#C4B5FD',
    fontSize: 12,
    fontWeight: '700',
  },
  inlineControl: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  inlineControlLabel: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  inlineControlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  inlineControlInput: {
    flex: 1,
    paddingVertical: 6,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#243554',
    backgroundColor: '#0C1424',
    color: '#E5E7EB',
    textAlign: 'center',
    fontWeight: '700',
  },
  inlineSmallButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111F36',
    borderWidth: 1,
    borderColor: '#243554',
  },
  inlineSmallButtonText: {
    color: '#E5E7EB',
    fontWeight: '700',
    fontSize: 14,
  },
  bulkModeChips: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 4,
  },
  bulkModeChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#243554',
    backgroundColor: '#0A172A',
  },
  bulkModeChipActive: {
    borderColor: '#38BDF8',
    backgroundColor: '#0EA5E933',
  },
  bulkModeChipText: {
    color: '#E2E8F0',
    fontSize: 12,
    fontWeight: '600',
  },
  bulkModeChipTextActive: {
    color: '#38BDF8',
  },
  setActionDisabled: {
    opacity: 0.4,
  },
  exerciseControlsRow: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: 8,
  },
  metricSelectorRow: {
    marginTop: 8,
    gap: 8,
  },
  metricChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1E2F4B',
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: '#0F1A2E',
  },
  metricChipActive: {
    borderColor: '#2563EB',
    backgroundColor: '#1E3A8A',
  },
  metricChipText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  metricChipTextActive: {
    color: '#BFDBFE',
  },
  stepperWrapper: {
    flex: 1,
  },
  exerciseNotes: {
    color: '#CBD5F5',
    fontSize: 13,
  },
  offlineNotesSection: {
    gap: 8,
  },
  referenceLabel: {
    color: '#E5E7EB',
    fontSize: 13,
  },
  offlineNotesInput: {
    minHeight: 80,
    backgroundColor: '#0E1B33',
    borderRadius: 12,
    padding: 12,
    color: '#F9FAFB',
    borderWidth: 1,
    borderColor: '#1E2B44',
  },
  referenceSection: {
    gap: 12,
  },
  referenceHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  referenceAddButton: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#13223A',
  },
  referenceAddText: {
    color: '#93C5FD',
    fontSize: 12,
  },
  referenceHelper: {
    color: '#94A3B8',
    fontSize: 12,
  },
  referenceRow: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  referenceInput: {
    flex: 1,
    backgroundColor: '#0E1B33',
    color: '#F9FAFB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: '#1E2B44',
  },
  referenceDelete: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#2B1A1A',
  },
  referenceDeleteText: {
    color: '#F87171',
    fontSize: 12,
    fontWeight: '600',
  },
  settingsCard: {
    backgroundColor: '#0B1424',
    padding: 18,
    borderRadius: 16,
    gap: 16,
    borderWidth: 1,
    borderColor: '#131F33',
  },
  settingsGroup: {
    gap: 12,
  },
  subSection: {
    gap: 12,
  },
  subSectionLabel: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  actionBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 16,
    borderTopWidth: 1,
    borderTopColor: '#111827',
    backgroundColor: '#050A17',
  },
  secondaryButton: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#F87171',
  },
  secondaryButtonText: {
    color: '#F87171',
    fontSize: 13,
  },
  actionSpacer: {
    flex: 1,
  },
  primaryButton: {
    flex: 1,
    backgroundColor: '#27AE60',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
  },
  primaryButtonDisabled: {
    opacity: 0.6,
  },
  primaryButtonLoading: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  primaryButtonLoadingText: {
    marginLeft: 10,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 16,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
  },
  modalClose: {
    color: '#93C5FD',
    fontSize: 14,
  },
  modalHelper: {
    color: '#9CA3AF',
    fontSize: 13,
  },
  presetList: {
    maxHeight: 260,
  },
  presetItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#1F2937',
  },
  presetInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  presetCopy: {
    flexShrink: 1,
  },
  presetName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '500',
  },
  presetMeta: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  presetSelect: {
    color: '#93C5FD',
    fontSize: 13,
  },
  customExerciseSection: {
    gap: 12,
  },
  modalHint: {
    color: '#9CA3AF',
    fontSize: 12,
    lineHeight: 18,
  },
  repModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  repModalContent: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 20,
    padding: 20,
    gap: 16,
  },
  repModalTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  repModalInput: {
    backgroundColor: '#111827',
    color: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 16,
    textAlign: 'center',
  },
  repModalActions: {
    flexDirection: 'row',
    gap: 12,
  },
  repModalButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#1F2937',
  },
  repModalButtonPrimary: {
    backgroundColor: '#FF6B35',
  },
  repModalButtonText: {
    color: '#FFFFFF',
    fontWeight: '600',
  },
});
