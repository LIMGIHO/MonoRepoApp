import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  ActivityIndicator,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  UIManager,
  View,
  Vibration,
  findNodeHandle,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useProgramContext } from '../../application/contexts/ProgramContext';
import { useWorkoutLogContext } from '../../application/contexts/WorkoutLogContext';
import type { ProgramDay } from '../../domain/entities/program';
import type {
  PerceivedIntensity,
  WorkoutExerciseLog,
  WorkoutSessionLog,
  WorkoutSetLog,
} from '../../domain/entities/workoutLog';
import { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'WorkoutLog'>;

type SetCircleLayout = {
  columns: number;
  gap: number;
  circleSize: number;
};

type RestTimerState = {
  exerciseId: string;
  exerciseName: string;
  setId: string;
  duration: number;
  secondsRemaining: number;
  expiresAt: number;
};

const dateKeyToUtcDate = (dateKey: string): Date => {
  const [year, month, day] = dateKey.split('-').map((value) => Number.parseInt(value, 10));
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
};

const formatDisplayDate = (dateKey: string): string => {
  const date = dateKeyToUtcDate(dateKey);
  return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일`;
};

const getTodayKey = (): string => new Date().toISOString().slice(0, 10);

const formatCountdown = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const rests = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rests).padStart(2, '0')}`;
};

const makeSetKey = (exerciseId: string, setId: string): string => `${exerciseId}:${setId}`;

const INTENSITY_OPTIONS: Array<{ value: PerceivedIntensity; label: string }> = [
  { value: 'easy', label: '가볍게' },
  { value: 'normal', label: '보통' },
  { value: 'hard', label: '힘듦' },
  { value: 'extreme', label: '한계' },
];

const INTENSITY_LABELS: Record<PerceivedIntensity, string> = INTENSITY_OPTIONS.reduce(
  (acc, cur) => ({ ...acc, [cur.value]: cur.label }),
  {} as Record<PerceivedIntensity, string>
);

const formatTimeHM = (timestamp?: number | null): string => {
  if (!timestamp) {
    return '-';
  }
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

const formatDurationLabel = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}분 ${String(secs).padStart(2, '0')}초`;
};

const DateSelector: React.FC<{
  date: string;
  onChange: (next: string) => void;
}> = ({ date, onChange }) => {
  const shiftDate = useCallback(
    (days: number) => {
      const current = dateKeyToUtcDate(date);
      const next = new Date(current.getTime() + days * 24 * 60 * 60 * 1000);
      onChange(next.toISOString().slice(0, 10));
    },
    [date, onChange]
  );

  return (
    <View style={styles.dateSelector}>
      <Pressable style={styles.dateButton} onPress={() => shiftDate(-1)}>
        <Text style={styles.dateButtonText}>◀︎ 이전</Text>
      </Pressable>
      <Text style={styles.dateText}>{formatDisplayDate(date)}</Text>
      <Pressable style={styles.dateButton} onPress={() => shiftDate(1)}>
        <Text style={styles.dateButtonText}>다음 ▶︎</Text>
      </Pressable>
    </View>
  );
};

const SessionStats: React.FC<{ session: WorkoutSessionLog }> = ({ session }) => {
  const startLabel = formatTimeHM(session.startedAt);
  const endLabel =
    session.endedAt != null
      ? formatTimeHM(session.endedAt)
      : session.status === 'in-progress'
        ? '진행 중'
        : '-';
  const durationSeconds =
    session.endedAt != null
      ? Math.max(0, Math.round((session.endedAt - session.startedAt) / 1000))
      : session.status === 'in-progress'
        ? Math.max(0, Math.round((Date.now() - session.startedAt) / 1000))
        : 0;
  const durationLabel = durationSeconds > 0 ? formatDurationLabel(durationSeconds) : '-';

  return (
    <View style={styles.timingRow}>
      <View style={styles.timingCard}>
        <Text style={styles.timingLabel}>시작</Text>
        <Text style={styles.timingValue}>{startLabel}</Text>
      </View>
      <View style={styles.timingCard}>
        <Text style={styles.timingLabel}>완료</Text>
        <Text style={styles.timingValue}>{endLabel}</Text>
      </View>
      <View style={styles.timingCard}>
        <Text style={styles.timingLabel}>수행 시간</Text>
        <Text style={styles.timingValue}>{durationLabel}</Text>
      </View>
    </View>
  );
};

type ExerciseLogCardProps = {
  exercise: WorkoutExerciseLog;
  layout: SetCircleLayout;
  onPressSet: (exerciseId: string, setId: string) => void;
  onLongPressSet: (exerciseId: string, setId: string) => void;
  onAdjustSetMetric: (
    exerciseId: string,
    setId: string,
    field: 'actualWeightKg' | 'actualReps',
    delta: number
  ) => void;
  registerSetRef: (key: string, node: View | null) => void;
  editingSetKey: string | null;
  activeSetKey: string | null;
  onResetSet: (exerciseId: string, setId: string) => void;
};

const ExerciseLogCard: React.FC<ExerciseLogCardProps> = ({
  exercise,
  layout,
  onPressSet,
  onLongPressSet,
  onAdjustSetMetric,
  registerSetRef,
  editingSetKey,
  activeSetKey,
  onResetSet,
}) => (
  <View style={styles.exerciseCard}>
    <View style={styles.exerciseHeader}>
      <Text style={styles.exerciseTitle}>{exercise.name}</Text>
      <Text style={styles.exerciseMeta}>기본 휴식 {exercise.restSeconds}s</Text>
    </View>
    <View style={styles.setCircleGrid}>
      {exercise.setLogs.map((set, setIndex) => {
        const key = makeSetKey(exercise.id, set.id);
        const isEditing = editingSetKey === key;
        const isActive = activeSetKey === key;
        const isCompleted = set.status === 'completed';
        const columnIndex = setIndex % layout.columns;
        const isRightColumn = columnIndex === layout.columns - 1;
        return (
          <View
            key={set.id}
            ref={(node) => registerSetRef(key, node)}
            style={[
              styles.setCircleWrapper,
              {
                width: `${100 / layout.columns}%`,
                paddingHorizontal: layout.gap / 2,
                marginBottom: layout.gap,
              },
            ]}
          >
            <Text style={styles.setCircleLabel}>세트 {set.setNumber}</Text>
            <Pressable
              style={[
                styles.setCircleButton,
                {
                  width: layout.circleSize,
                  height: layout.circleSize,
                  borderRadius: layout.circleSize / 2,
                },
                isCompleted && set.actualReps >= set.targetReps && styles.setCircleButtonCompleted,
                isCompleted && set.actualReps < set.targetReps && styles.setCircleButtonFailed,
                set.status === 'skipped' && styles.setCircleButtonSkipped,
                isActive && styles.setCircleButtonActive,
                isEditing && styles.setCircleButtonEditing,
              ]}
              onPress={() => onPressSet(exercise.id, set.id)}
              onLongPress={() => onLongPressSet(exercise.id, set.id)}
            >
              <Text
                style={[
                  styles.setCircleReps,
                  (set.status === 'failed' || (isCompleted && set.actualReps < set.targetReps)) && styles.setCircleRepsFailed,
                ]}
              >
                {set.actualReps}
              </Text>
              <Text
                style={[
                  styles.setCircleWeight,
                  (set.status === 'failed' || (isCompleted && set.actualReps < set.targetReps)) && styles.setCircleRepsFailed,
                ]}
              >
                {set.actualWeightKg.toFixed(1)}kg
              </Text>
            </Pressable>
            {isEditing ? <View style={styles.editBadge} /> : null}
          </View>
        );
      })}
    </View>
    {exercise.notes ? <Text style={styles.exerciseNote}>{exercise.notes}</Text> : null}
  </View>
);

export const WorkoutLogScreen: React.FC<Props> = ({ route, navigation }) => {
  const { programs } = useProgramContext();
  const { startSession, updateSession, completeSession, abortSession, getSessionFor } = useWorkoutLogContext();
  const [selectedProgramId, setSelectedProgramId] = useState<string | null>(route.params?.programId ?? null);
  const [selectedDayId, setSelectedDayId] = useState<string | null>(route.params?.dayId ?? null);
  const [selectedDate, setSelectedDate] = useState<string>(route.params?.date ?? getTodayKey());
  const [isStarting, setIsStarting] = useState(false);
  const [alarmSoundEnabled, setAlarmSoundEnabled] = useState(false);
  const [editingSet, setEditingSet] = useState<{ exerciseId: string; setId: string } | null>(null);
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);
  const [restCompleteMessage, setRestCompleteMessage] = useState<string | null>(null);
  const [programPickerVisible, setProgramPickerVisible] = useState(false);
  const [fabMenuOpen, setFabMenuOpen] = useState(false);
  const [selectedIntensity, setSelectedIntensity] = useState<PerceivedIntensity | null>(null);
  const restMessageTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scrollRef = useRef<ScrollView | null>(null);
  const setRefs = useRef<Record<string, View | null>>({});
  const { width: windowWidth } = useWindowDimensions();

  const setCircleLayout = useMemo<SetCircleLayout>(() => {
    const columns = 5;
    const gap = 8;
    // container(16) + exerciseCard(16) = 32 * 2 = 64
    const totalHorizontalPadding = (16 + 16) * 2;
    const usableWidth = windowWidth - totalHorizontalPadding;
    const approximateSize = (usableWidth - gap * (columns - 1)) / columns;
    const circleSize = Math.max(42, Math.min(approximateSize, 64));
    return { columns, gap, circleSize };
  }, [windowWidth]);

  const registerSetRef = useCallback((key: string, node: View | null) => {
    if (node) {
      setRefs.current[key] = node;
    } else {
      delete setRefs.current[key];
    }
  }, []);

  const scrollToSetKey = useCallback((key: string) => {
    const scrollView = scrollRef.current;
    const target = setRefs.current[key];
    if (!scrollView || !target) {
      return;
    }
    const targetHandle = findNodeHandle(target);
    const innerRef: any = (scrollView as unknown as { getInnerViewRef?: () => unknown })?.getInnerViewRef?.() ?? null;
    const scrollInnerHandle = (innerRef ? findNodeHandle(innerRef) : findNodeHandle(scrollView)) ?? null;
    if (!targetHandle || !scrollInnerHandle) {
      return;
    }
    UIManager.measureLayout(
      targetHandle,
      scrollInnerHandle,
      () => {},
      (_x, y) => {
        scrollView.scrollTo({ y: Math.max(0, y - 140), animated: true });
      }
    );
  }, []);

  useEffect(() => {
    if (!selectedProgramId && programs.length > 0) {
      setSelectedProgramId(programs[0].id);
    }
  }, [programs, selectedProgramId]);

  const selectedProgram = useMemo(
    () => programs.find((program) => program.id === selectedProgramId) ?? null,
    [programs, selectedProgramId]
  );

  useEffect(() => {
    if (!selectedProgram) {
      return;
    }
    if (!selectedDayId || !selectedProgram.days.some((day) => day.id === selectedDayId)) {
      setSelectedDayId(selectedProgram.days[0]?.id ?? null);
    }
  }, [selectedDayId, selectedProgram]);

  const selectedDay: ProgramDay | null = useMemo(() => {
    if (!selectedProgram || !selectedDayId) {
      return null;
    }
    return selectedProgram.days.find((day) => day.id === selectedDayId) ?? null;
  }, [selectedDayId, selectedProgram]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title:
        selectedProgram && selectedDay
          ? `${selectedProgram.name} · ${selectedDay.title}`
          : selectedProgram
            ? selectedProgram.name
            : '운동 기록',
      headerRight: () =>
        programs.length > 0 ? (
          <Pressable style={styles.headerProgramButton} onPress={() => setProgramPickerVisible(true)}>
            <Text style={styles.headerProgramButtonText}>운동 변경</Text>
          </Pressable>
        ) : null,
    });
  }, [navigation, programs.length, selectedDay?.title, selectedProgram?.name]);

  useEffect(() => {
    if (programs.length === 0) {
      setProgramPickerVisible(false);
    }
  }, [programs.length]);

  const activeSession = useMemo(() => {
    if (!selectedProgram || !selectedDay) {
      return undefined;
    }
    return getSessionFor(selectedProgram.id, selectedDay.id, selectedDate);
  }, [getSessionFor, selectedDate, selectedDay, selectedProgram]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'in-progress') {
      setFabMenuOpen(false);
    }
  }, [activeSession?.status]);

  useEffect(() => {
    if (programPickerVisible) {
      setFabMenuOpen(false);
    }
  }, [programPickerVisible]);

  useEffect(() => {
    if (activeSession) {
      setSelectedIntensity(activeSession.perceivedIntensity ?? null);
    } else {
      setSelectedIntensity(null);
    }
  }, [activeSession?.id, activeSession?.perceivedIntensity]);

  const handleSelectProgramFromPicker = useCallback(
    (programId: string) => {
      setSelectedProgramId(programId);
      const program = programs.find((item) => item.id === programId);
      if (program) {
        const orderedDays = [...program.days].sort((a, b) => a.order - b.order);
        setSelectedDayId((currentDayId) =>
          currentDayId && orderedDays.some((day) => day.id === currentDayId)
            ? currentDayId
            : orderedDays[0]?.id ?? null
        );
      } else {
        setSelectedDayId(null);
      }
    },
    [programs]
  );

  const handleSelectDayFromPicker = useCallback((dayId: string) => {
    setSelectedDayId(dayId);
    setProgramPickerVisible(false);
  }, []);

  useEffect(() => {
    if (!editingSet || !activeSession) {
      return;
    }
    const exists = activeSession.exerciseLogs.some(
      (exercise) =>
        exercise.id === editingSet.exerciseId && exercise.setLogs.some((set) => set.id === editingSet.setId)
    );
    if (!exists) {
      setEditingSet(null);
    }
  }, [activeSession, editingSet]);


  const startRestTimer = useCallback((exercise: WorkoutExerciseLog, setId: string) => {
    if (!exercise.restSeconds || exercise.restSeconds <= 0) {
      return;
    }
    const expiresAt = Date.now() + exercise.restSeconds * 1000;
    setRestTimer({
      exerciseId: exercise.id,
      setId,
      exerciseName: exercise.name,
      duration: exercise.restSeconds,
      secondsRemaining: exercise.restSeconds,
      expiresAt,
    });
  }, []);

  useEffect(() => {
    if (!restTimer) {
      return;
    }
    const interval = setInterval(() => {
      setRestTimer((prev) => {
        if (!prev) {
          return null;
        }
        const remaining = Math.max(0, Math.round((prev.expiresAt - Date.now()) / 1000));
        if (remaining === prev.secondsRemaining) {
          return prev;
        }
        return { ...prev, secondsRemaining: remaining };
      });
    }, 500);
    return () => clearInterval(interval);
  }, [restTimer?.exerciseId, restTimer?.setId, restTimer?.expiresAt]);

  const handleRestTimerComplete = useCallback(() => {
    if (alarmSoundEnabled) {
      Vibration.vibrate([0, 180, 120, 180, 120, 180]);
    } else {
      Vibration.vibrate(300);
    }
    if (restMessageTimeoutRef.current) {
      clearTimeout(restMessageTimeoutRef.current);
    }
    setRestCompleteMessage('휴식이 끝났어요! 다음 세트를 진행하세요.');
    restMessageTimeoutRef.current = setTimeout(() => {
      setRestCompleteMessage(null);
      restMessageTimeoutRef.current = null;
    }, 4000);
  }, [alarmSoundEnabled]);

  useEffect(() => {
    if (restTimer && restTimer.secondsRemaining === 0) {
      handleRestTimerComplete();
      setRestTimer(null);
    }
  }, [handleRestTimerComplete, restTimer]);

  useEffect(
    () => () => {
      if (restMessageTimeoutRef.current) {
        clearTimeout(restMessageTimeoutRef.current);
      }
    },
    []
  );

  const adjustRestTimer = useCallback((delta: number) => {
    setRestTimer((current) => {
      if (!current) {
        return current;
      }
      const nextRemaining = Math.max(0, current.secondsRemaining + delta);
      const now = Date.now();
      const nextExpiresAt = now + nextRemaining * 1000;
      return {
        ...current,
        secondsRemaining: nextRemaining,
        expiresAt: nextExpiresAt,
      };
    });
  }, []);

  const handleRestartRestTimer = useCallback(() => {
    setRestTimer((current) => {
      if (!current) {
        return current;
      }
      const now = Date.now();
      return {
        ...current,
        secondsRemaining: current.duration,
        expiresAt: now + current.duration * 1000,
      };
    });
  }, []);

  const handleSkipRestTimer = useCallback(() => {
    setRestTimer(null);
  }, []);

  const handleDismissRestMessage = useCallback(() => {
    if (restMessageTimeoutRef.current) {
      clearTimeout(restMessageTimeoutRef.current);
      restMessageTimeoutRef.current = null;
    }
    setRestCompleteMessage(null);
  }, []);

  const sessionId = activeSession?.id ?? null;
  const editingSetKey = editingSet ? makeSetKey(editingSet.exerciseId, editingSet.setId) : null;
  const activeRestKey = restTimer ? makeSetKey(restTimer.exerciseId, restTimer.setId) : null;

  const handleDismissEditingSet = useCallback(() => {
    if (editingSet) {
      setEditingSet(null);
    }
  }, [editingSet]);

  const editingSetData = useMemo(() => {
    if (!editingSet || !activeSession) {
      return null;
    }
    const exercise = activeSession.exerciseLogs.find((item) => item.id === editingSet.exerciseId);
    if (!exercise) {
      return null;
    }
    const setLog = exercise.setLogs.find((item) => item.id === editingSet.setId);
    if (!setLog) {
      return null;
    }
    return { exercise, setLog };
  }, [activeSession, editingSet]);



  const handleStartSession = useCallback(async () => {
    if (!selectedProgram || !selectedDay) {
      return;
    }
    setIsStarting(true);
    try {
      await startSession({ program: selectedProgram, day: selectedDay, date: selectedDate });
    } finally {
      setIsStarting(false);
    }
  }, [selectedDate, selectedDay, selectedProgram, startSession]);

  const handleRestartSession = useCallback(async () => {
    if (!selectedProgram || !selectedDay) {
      return;
    }
    setIsStarting(true);
    try {
      await startSession({ program: selectedProgram, day: selectedDay, date: selectedDate, forceNew: true });
    } finally {
      setIsStarting(false);
    }
  }, [selectedDate, selectedDay, selectedProgram, startSession]);

  const getNextSetTarget = useCallback(
    (exerciseId: string, setId: string) => {
      if (!activeSession) {
        return null;
      }
      const exerciseIndex = activeSession.exerciseLogs.findIndex((exercise) => exercise.id === exerciseId);
      if (exerciseIndex < 0) {
        return null;
      }
      const exercise = activeSession.exerciseLogs[exerciseIndex];
      const setIndex = exercise.setLogs.findIndex((set) => set.id === setId);
      if (setIndex < 0) {
        return null;
      }
      if (setIndex < exercise.setLogs.length - 1) {
        return { exerciseId, setId: exercise.setLogs[setIndex + 1].id };
      }
      for (let i = exerciseIndex + 1; i < activeSession.exerciseLogs.length; i += 1) {
        const nextExercise = activeSession.exerciseLogs[i];
        if (nextExercise.setLogs.length > 0) {
          return { exerciseId: nextExercise.id, setId: nextExercise.setLogs[0].id };
        }
      }
      return null;
    },
    [activeSession]
  );

  const handleAdjustSetMetric = useCallback(
    (exerciseId: string, setId: string, field: 'actualWeightKg' | 'actualReps', delta: number) => {
      if (!sessionId) {
        return;
      }
      updateSession(sessionId, (session) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exercise) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          return {
            ...exercise,
            setLogs: exercise.setLogs.map((set) => {
              if (set.id !== setId) {
                return set;
              }
              if (field === 'actualWeightKg') {
                const nextValue = Math.max(0, Math.round((set.actualWeightKg + delta) * 10) / 10);
                return { ...set, actualWeightKg: nextValue };
              }
              return { ...set, actualReps: Math.max(0, set.actualReps + delta) };
            }),
          };
        }),
      }));
    },
    [sessionId, updateSession]
  );

  const handleResetSetProgress = useCallback(
    (exerciseId: string, setId: string) => {
      if (!sessionId) {
        return;
      }
      updateSession(sessionId, (session) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exercise) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          return {
            ...exercise,
            setLogs: exercise.setLogs.map((set) =>
              set.id === setId
                ? {
                    ...set,
                    actualReps: set.targetReps,
                    status: 'pending',
                  }
                : set
            ),
          };
        }),
      }));
    },
    [sessionId, updateSession]
  );

  const handleModalAdjustMetric = useCallback(
    (field: 'actualWeightKg' | 'actualReps', delta: number) => {
      if (!editingSet) {
        return;
      }
      handleAdjustSetMetric(editingSet.exerciseId, editingSet.setId, field, delta);
    },
    [editingSet, handleAdjustSetMetric]
  );

  const handleModalResetProgress = useCallback(() => {
    if (!editingSet) {
      return;
    }
    handleResetSetProgress(editingSet.exerciseId, editingSet.setId);
    handleDismissEditingSet();
  }, [editingSet, handleDismissEditingSet, handleResetSetProgress]);

  const handlePressSet = useCallback(
    (exerciseId: string, setId: string) => {
      if (!sessionId || !activeSession) {
        return;
      }
      const exercise = activeSession.exerciseLogs.find((item) => item.id === exerciseId);
      const setLog = exercise?.setLogs.find((log) => log.id === setId);
      if (!exercise || !setLog) {
        return;
      }

      if (setLog.status === 'completed') {
        const nextReps = setLog.actualReps - 1;
        const restored = nextReps <= 0 ? setLog.targetReps : nextReps;
        updateSession(sessionId, (session) => ({
          ...session,
          exerciseLogs: session.exerciseLogs.map((exerciseItem) => {
            if (exerciseItem.id !== exerciseId) {
              return exerciseItem;
            }
            return {
              ...exerciseItem,
              setLogs: exerciseItem.setLogs.map((setItem) =>
                setItem.id === setId ? { ...setItem, actualReps: Math.max(1, restored) } : setItem
              ),
            };
          }),
        }));
        return;
      }

      updateSession(sessionId, (session) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exerciseItem) => {
          if (exerciseItem.id !== exerciseId) {
            return exerciseItem;
          }
          return {
            ...exerciseItem,
            setLogs: exerciseItem.setLogs.map((setItem) =>
              setItem.id === setId
                ? {
                    ...setItem,
                    status: 'completed',
                    actualReps: Math.max(1, setItem.actualReps),
                  }
                : setItem
            ),
          };
        }),
      }));

      setEditingSet(null);
      if (exercise.restSeconds > 0) {
        startRestTimer(exercise, setId);
      }
      const nextTarget = getNextSetTarget(exerciseId, setId);
      if (nextTarget) {
        scrollToSetKey(makeSetKey(nextTarget.exerciseId, nextTarget.setId));
      }
    },
    [activeSession, getNextSetTarget, handleAdjustSetMetric, scrollToSetKey, sessionId, startRestTimer, updateSession]
  );


  const handleLongPressSet = useCallback((exerciseId: string, setId: string) => {
    setEditingSet((prev) => {
      if (prev && prev.exerciseId === exerciseId && prev.setId === setId) {
        return null;
      }
      return { exerciseId, setId };
    });
  }, []);

  const handleWearableMetricChange = useCallback(
    (field: 'averageHeartRate' | 'calories', value: string) => {
      if (!sessionId) {
        return;
      }
      const sanitized = value.replace(/[^0-9.]/g, '');
      const numericValue = sanitized.length === 0 ? null : Number.parseFloat(sanitized);
      updateSession(sessionId, (session) => ({
        ...session,
        wearableMetrics: {
          averageHeartRate: session.wearableMetrics?.averageHeartRate ?? null,
          maxHeartRate: session.wearableMetrics?.maxHeartRate ?? null,
          calories: session.wearableMetrics?.calories ?? null,
          [field]: Number.isFinite(numericValue) ? Math.max(0, numericValue ?? 0) : null,
        },
      }));
    },
    [sessionId, updateSession]
  );

  const handleUpdateNotes = useCallback(
    (value: string) => {
      if (!sessionId) {
        return;
      }
      updateSession(sessionId, (session) => ({
        ...session,
        notes: value,
      }));
    },
    [sessionId, updateSession]
  );

  const handleComplete = useCallback(() => {
    if (!sessionId) {
      return;
    }
    completeSession(sessionId);
  }, [completeSession, sessionId]);

  const handleAbort = useCallback(() => {
    if (!sessionId) {
      return;
    }
    abortSession(sessionId);
  }, [abortSession, sessionId]);

  const handleUndoCompletion = useCallback(() => {
    if (!sessionId || !activeSession || activeSession.status !== 'completed') {
      return;
    }
    Alert.alert('완료를 취소할까요?', '세션을 다시 진행 중 상태로 되돌립니다.', [
      { text: '유지', style: 'cancel' },
      {
        text: '취소하고 계속하기',
        style: 'destructive',
        onPress: () => {
          updateSession(sessionId, (session) => ({
            ...session,
            status: 'in-progress',
            endedAt: null,
            perceivedIntensity: null,
          }));
        },
      },
    ]);
  }, [activeSession, sessionId, updateSession]);

  const handleSelectIntensity = useCallback(
    (value: PerceivedIntensity) => {
      if (!sessionId || !activeSession || activeSession.status !== 'in-progress') {
        return;
      }
      setSelectedIntensity(value);
      updateSession(sessionId, (session) => ({
        ...session,
        perceivedIntensity: value,
      }));
      Alert.alert('운동을 마무리할까요?', '선택한 강도로 오늘 운동을 마무리할까요?', [
        { text: '계속 운동', style: 'cancel' },
        {
          text: '세션 완료',
          onPress: () => {
            handleComplete();
          },
        },
      ]);
    },
    [activeSession, handleComplete, sessionId, updateSession]
  );

  if (programs.length === 0) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.emptyContainer}>
          <Text style={styles.emptyTitle}>먼저 운동 프로그램을 만들어주세요</Text>
          <Text style={styles.emptySubtitle}>프로그램을 선택해야 기록을 시작할 수 있어요.</Text>
        </View>
      </SafeAreaView>
    );
  }

  const activeRestSeconds = restTimer?.secondsRemaining ?? 0;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.content}>
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.container}
          onScrollBeginDrag={() => setFabMenuOpen(false)}
          onTouchStart={() => setFabMenuOpen(false)}
        >
            <View style={styles.dateStandalone}>
              <DateSelector date={selectedDate} onChange={setSelectedDate} />
            </View>

            <View style={styles.section}>
              <Text style={styles.sectionLabel}>세션 상태</Text>
              {activeSession ? (
                <>
                  <View style={styles.sessionStatusRow}>
                    <View style={styles.sessionStatusLeft}>
                      <View
                        style={[
                          styles.sessionStatusBadge,
                          activeSession.status === 'completed' && styles.sessionStatusCompleted,
                          activeSession.status === 'aborted' && styles.sessionStatusAborted,
                        ]}
                      >
                        <Text style={styles.sessionStatusText}>
                          {activeSession.status === 'completed' && '완료된 세션'}
                          {activeSession.status === 'aborted' && '중단된 세션'}
                          {activeSession.status === 'in-progress' && '진행 중'}
                        </Text>
                      </View>
                      {activeSession.status === 'completed' && activeSession.perceivedIntensity ? (
                        <View style={styles.sessionIntensityBadge}>
                          <Text style={styles.sessionIntensityLabel}>오늘 강도</Text>
                          <Text style={styles.sessionIntensityValue}>
                            {INTENSITY_LABELS[activeSession.perceivedIntensity]}
                          </Text>
                        </View>
                      ) : null}
                    </View>
                    {activeSession.status === 'completed' ? (
                      <Pressable style={styles.undoButton} onPress={handleUndoCompletion}>
                        <Text style={styles.undoButtonText}>완료 취소</Text>
                      </Pressable>
                    ) : null}
                  </View>
                  <SessionStats session={activeSession} />
                  <View style={styles.statSummaryRow}>
                    <View style={styles.statSummaryCard}>
                      <Text style={styles.statSummaryLabel}>총 볼륨</Text>
                      <Text style={styles.statSummaryValue}>{activeSession.stats.totalVolumeKg.toFixed(1)}kg</Text>
                    </View>
                    <View style={styles.statSummaryCard}>
                      <Text style={styles.statSummaryLabel}>완료 세트</Text>
                      <Text style={styles.statSummaryValue}>
                        {activeSession.stats.completedSets}/{activeSession.stats.totalSets}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.sessionHelperText}>
                    {activeSession.status === 'in-progress'
                      ? '오른쪽 아래 + 버튼으로 세션 완료·중단을 선택하세요.'
                      : '강도 기록과 메모로 오늘 세션을 정리해보세요.'}
                  </Text>
                </>
              ) : (
                <View style={styles.sessionPlaceholder}>
                  <Text style={styles.sessionPlaceholderText}>아직 세션이 없습니다.</Text>
                  <Pressable style={styles.primaryButton} onPress={handleStartSession} disabled={isStarting || !selectedDay}>
                    {isStarting ? (
                      <ActivityIndicator color="#050607" />
                    ) : (
                      <Text style={styles.primaryButtonText}>세션 시작</Text>
                    )}
                  </Pressable>
                </View>
              )}
            </View>

        {activeSession ? (
          <>
        <View style={styles.section}>
              <Text style={styles.sectionLabel}>운동 기록</Text>
              {activeSession.exerciseLogs.map((exercise) => (
                <ExerciseLogCard
                  key={exercise.id}
                  exercise={exercise}
                  layout={setCircleLayout}
                  onPressSet={handlePressSet}
                  onLongPressSet={handleLongPressSet}
                  onAdjustSetMetric={handleAdjustSetMetric}
                  registerSetRef={registerSetRef}
                  editingSetKey={editingSetKey}
                  activeSetKey={activeRestKey}
                  onResetSet={handleResetSetProgress}
                />
              ))}
            </View>
            {/* TODO: 웨어러블 연동이 마련되면 해당 섹션을 활성화하세요.
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>웨어러블 데이터</Text>
              <View style={styles.wearableRow}>
                <View style={styles.wearableInputGroup}>
                  <Text style={styles.wearableLabel}>평균 심박수 (bpm)</Text>
                  <TextInput
                    style={styles.wearableInput}
                    keyboardType="numeric"
                    placeholder="예: 125"
                    placeholderTextColor="#6B7280"
                    value={activeSession.wearableMetrics?.averageHeartRate?.toString() ?? ''}
                    onChangeText={(text) => handleWearableMetricChange('averageHeartRate', text)}
                  />
                </View>
                <View style={styles.wearableInputGroup}>
                  <Text style={styles.wearableLabel}>칼로리 (kcal)</Text>
                  <TextInput
                    style={styles.wearableInput}
                    keyboardType="numeric"
                    placeholder="예: 540"
                    placeholderTextColor="#6B7280"
                    value={activeSession.wearableMetrics?.calories?.toString() ?? ''}
                    onChangeText={(text) => handleWearableMetricChange('calories', text)}
                  />
                </View>
              </View>
            </View>
            */}
            {activeSession.status === 'in-progress' ? (
              <View style={styles.section}>
                <Text style={styles.sectionLabel}>오늘 완료한 운동 강도는 어땠나요?</Text>
                <View style={styles.intensityRow}>
                  {INTENSITY_OPTIONS.map((option) => (
                    <Pressable
                      key={option.value}
                      style={[
                        styles.intensityChip,
                        selectedIntensity === option.value && styles.intensityChipSelected,
                      ]}
                      onPress={() => handleSelectIntensity(option.value)}
                    >
                      <Text
                        style={[
                          styles.intensityChipText,
                          selectedIntensity === option.value && styles.intensityChipTextSelected,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.intensityHelper}>선택 후 ‘세션 완료’를 누르면 운동이 마무리돼요.</Text>
              </View>
            ) : null}
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>세션 메모</Text>
              <TextInput
                style={styles.notesInput}
                placeholder="오늘 컨디션, 웨어러블 데이터 등을 기록하세요."
                placeholderTextColor="#6B7280"
                multiline
                value={activeSession.notes ?? ''}
                onChangeText={handleUpdateNotes}
              />
            </View>
            </>
          ) : null}
        </ScrollView>

        <View
          style={styles.alertDock}
          onStartShouldSetResponderCapture={() => {
            setFabMenuOpen(false);
            return false;
          }}
        >
          {restTimer ? (
            <View style={styles.restTimerCard}>
              <View style={styles.restTimerLeft}>
                <Text style={styles.restTimerLabel}>{restTimer.exerciseName}</Text>
                <Text style={styles.restTimerCountdown}>{formatCountdown(activeRestSeconds)}</Text>
             </View>
             <View style={styles.restTimerGrid}>
               <Pressable
                 style={[styles.restTimerGridButton, styles.restTimerPrimary]}
                 onPress={handleRestartRestTimer}
               >
                 <Text style={styles.restTimerControlText}>재시작</Text>
               </Pressable>
               <Pressable
                 style={styles.restTimerGridButton}
                 onPress={() => adjustRestTimer(10)}
               >
                 <Text style={styles.restTimerControlText}>+10s</Text>
               </Pressable>
               <Pressable
                 style={[styles.restTimerGridButton, styles.restTimerDanger]}
                 onPress={handleSkipRestTimer}
               >
                 <Text style={styles.restTimerControlText}>건너뛰기</Text>
               </Pressable>
               <Pressable
                 style={styles.restTimerGridButton}
                 onPress={() => adjustRestTimer(-10)}
               >
                 <Text style={styles.restTimerControlText}>-10s</Text>
               </Pressable>
             </View>
           </View>
         ) : null}
          {restCompleteMessage ? (
            <View style={styles.restCompleteBanner}>
              <Text style={styles.restCompleteText}>{restCompleteMessage}</Text>
              <Pressable onPress={handleDismissRestMessage}>
                <Text style={styles.restCompleteDismiss}>확인</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={styles.alertDockHeader}>
            <Text style={styles.alertDockTitle}>휴식 알림</Text>
            <Text style={styles.alertDockHelper}>기본은 진동이며, 필요 시 알람음을 함께 재생할 수 있어요.</Text>
            <Pressable
              style={[styles.alertCheckbox, alarmSoundEnabled && styles.alertCheckboxChecked]}
              onPress={() => setAlarmSoundEnabled((prev) => !prev)}
            >
              <View style={[styles.alertCheckboxBox, alarmSoundEnabled && styles.alertCheckboxBoxChecked]} />
              <Text style={styles.alertCheckboxLabel}>알람음 강제 재생</Text>
            </Pressable>
          </View>
        </View>
        {activeSession && activeSession.status === 'in-progress' ? (
          <View pointerEvents="box-none" style={styles.fabContainer}>
            {fabMenuOpen ? (
              <View style={styles.fabMenu}>
                <Pressable
                  style={styles.fabMenuButton}
                  onPress={() => {
                    setFabMenuOpen(false);
                    handleComplete();
                  }}
                >
                  <Text style={styles.fabMenuButtonText}>세션 완료</Text>
                </Pressable>
                <Pressable
                  style={[styles.fabMenuButton, styles.fabMenuDanger]}
                  onPress={() => {
                    setFabMenuOpen(false);
                    handleAbort();
                  }}
                >
                  <Text style={styles.fabMenuButtonText}>중단</Text>
                </Pressable>
              </View>
            ) : null}
            <Pressable style={styles.fabButton} onPress={() => setFabMenuOpen((prev) => !prev)}>
              <Text style={styles.fabButtonIcon}>＋</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {programPickerVisible ? (
        <Modal
          visible
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={() => setProgramPickerVisible(false)}
        >
          <View style={styles.pickerOverlay}>
            <Pressable style={styles.pickerBackdrop} onPress={() => setProgramPickerVisible(false)} />
            <View style={styles.pickerCard}>
              <Text style={styles.pickerTitle}>운동 프로그램 선택</Text>
              {programs.length === 0 ? (
                <Text style={styles.pickerEmptyText}>등록된 프로그램이 없습니다.</Text>
              ) : (
                <ScrollView style={styles.pickerScroll} contentContainerStyle={styles.pickerScrollContent}>
                  {programs.map((program) => {
                    const isSelected = selectedProgramId === program.id;
                    const orderedDays = [...program.days].sort((a, b) => a.order - b.order);
                    return (
                      <View
                        key={program.id}
                        style={[styles.pickerProgramItem, isSelected && styles.pickerProgramItemSelected]}
                      >
                        <Pressable
                          style={styles.pickerProgramHeader}
                          onPress={() => handleSelectProgramFromPicker(program.id)}
                        >
                          <View>
                            <Text style={styles.pickerProgramName}>{program.name}</Text>
                            <Text style={styles.pickerProgramMeta}>
                              {program.splitCount}분할 · {program.days.length}일
                            </Text>
                          </View>
                          {isSelected ? <Text style={styles.pickerProgramIndicator}>선택됨</Text> : null}
                        </Pressable>
                        {isSelected && orderedDays.length > 0 ? (
                          <View style={styles.pickerDayRow}>
                            {orderedDays.map((day) => (
                              <Pressable
                                key={day.id}
                                style={[
                                  styles.pickerDayChip,
                                  selectedDayId === day.id && styles.pickerDayChipSelected,
                                ]}
                                onPress={() => handleSelectDayFromPicker(day.id)}
                              >
                                <Text
                                  style={[
                                    styles.pickerDayChipText,
                                    selectedDayId === day.id && styles.pickerDayChipTextSelected,
                                  ]}
                                >
                                  {day.title}
                                </Text>
                              </Pressable>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </ScrollView>
              )}
              <Pressable style={styles.pickerCloseButton} onPress={() => setProgramPickerVisible(false)}>
                <Text style={styles.pickerCloseText}>닫기</Text>
              </Pressable>
            </View>
          </View>
        </Modal>
      ) : null}
      {editingSetData ? (
        <Modal
          visible
          transparent
          animationType="fade"
          statusBarTranslucent
          onRequestClose={handleDismissEditingSet}
        >
          <View style={styles.setModalOverlay}>
            <Pressable style={styles.setModalBackdrop} onPress={handleDismissEditingSet} />
            <View style={styles.setModalCard}>
              <View style={styles.setModalHeader}>
                <View>
                  <Text style={styles.setModalEyebrow}>{editingSetData.exercise.name}</Text>
                  <Text style={styles.setModalTitle}>세트 {editingSetData.setLog.setNumber}</Text>
                </View>
              </View>
              <Text style={styles.setModalSubtitle}>
                목표 {editingSetData.setLog.targetWeightKg.toFixed(1)}kg · {editingSetData.setLog.targetReps}회
              </Text>
              <View style={styles.setModalMetricRow}>
                <View style={styles.setModalMetric}>
                  <Text style={styles.setModalMetricLabel}>중량 (kg)</Text>
                  <View style={styles.setModalControls}>
                    <Pressable
                      style={styles.setModalButton}
                      onPress={() => handleModalAdjustMetric('actualWeightKg', -1)}
                    >
                      <Text style={styles.setModalButtonText}>-</Text>
                    </Pressable>
                    <Text style={styles.setModalValue}>{editingSetData.setLog.actualWeightKg.toFixed(1)}</Text>
                    <Pressable
                      style={styles.setModalButton}
                      onPress={() => handleModalAdjustMetric('actualWeightKg', 1)}
                    >
                      <Text style={styles.setModalButtonText}>+</Text>
                    </Pressable>
                  </View>
                </View>
                <View style={styles.setModalMetric}>
                  <Text style={styles.setModalMetricLabel}>반복 (회)</Text>
                  <View style={styles.setModalControls}>
                    <Pressable
                      style={styles.setModalButton}
                      onPress={() => handleModalAdjustMetric('actualReps', -1)}
                    >
                      <Text style={styles.setModalButtonText}>-</Text>
                    </Pressable>
                    <Text style={styles.setModalValue}>{editingSetData.setLog.actualReps}</Text>
                    <Pressable
                      style={styles.setModalButton}
                      onPress={() => handleModalAdjustMetric('actualReps', 1)}
                    >
                      <Text style={styles.setModalButtonText}>+</Text>
                    </Pressable>
                  </View>
                </View>
              </View>
              <View style={styles.setModalActionRow}>
                <Pressable style={[styles.setModalActionButton, styles.setModalResetButton]} onPress={handleModalResetProgress}>
                  <Text style={styles.setModalActionText}>진행 회수 초기화</Text>
                </Pressable>
                <Pressable style={[styles.setModalActionButton, styles.setModalCloseButton]} onPress={handleDismissEditingSet}>
                  <Text style={styles.setModalActionText}>닫기</Text>
                </Pressable>
              </View>
            </View>
          </View>
        </Modal>
      ) : null}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
    position: 'relative',
  },
  headerProgramButton: {
    marginRight: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0F172A',
  },
  headerProgramButtonText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  content: {
    flex: 1,
    zIndex: 1,
  },
  scroll: {
    flex: 1,
  },
  container: {
    padding: 16,
    paddingBottom: 200,
    gap: 24,
  },
  dateStandalone: {
    marginBottom: 4,
  },
  section: {
    gap: 12,
  },
  sectionLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 8,
    letterSpacing: 0.4,
  },
  dateSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  dateButton: {
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  dateButtonText: {
    color: '#9CA3AF',
    fontSize: 12,
  },
  dateText: {
    color: '#F3F4F6',
    fontSize: 14,
    fontWeight: '600',
  },
  timingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  timingCard: {
    flex: 1,
    minWidth: 90,
    backgroundColor: '#0B1120',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  timingLabel: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  timingValue: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
    marginTop: 4,
  },
  statSummaryRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  statSummaryCard: {
    flex: 1,
    minWidth: 120,
    backgroundColor: '#0B1220',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  statSummaryLabel: {
    color: '#9CA3AF',
    fontSize: 11,
  },
  statSummaryValue: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
    marginTop: 4,
  },
  sessionStatusBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#1E3A8A',
  },
  sessionStatusCompleted: {
    backgroundColor: '#064E3B',
  },
  sessionStatusAborted: {
    backgroundColor: '#7F1D1D',
  },
  sessionStatusText: {
    color: '#F3F4F6',
    fontSize: 12,
    fontWeight: '600',
  },
  sessionStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  sessionStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  sessionIntensityBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: '#052818',
  },
  sessionIntensityLabel: {
    color: '#6EE7B7',
    fontSize: 12,
    fontWeight: '600',
  },
  sessionIntensityValue: {
    color: '#BBF7D0',
    fontSize: 12,
    fontWeight: '700',
  },
  sessionHelperText: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 10,
  },
  undoButton: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#111827',
  },
  undoButtonText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  sessionPlaceholder: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#1F2937',
    gap: 12,
  },
  sessionPlaceholderText: {
    color: '#E5E7EB',
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: '#27AE60',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryButtonText: {
    color: '#04120B',
    fontWeight: '700',
    fontSize: 16,
  },
  exerciseCard: {
    backgroundColor: '#0B1220',
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    marginBottom: 16,
  },
  exerciseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  exerciseTitle: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '600',
    flex: 1,
  },
  exerciseMeta: {
    color: '#9CA3AF',
    fontSize: 12,
    textAlign: 'right',
  },
  exerciseNote: {
    color: '#93C5FD',
    marginTop: 4,
    fontSize: 12,
  },
  setCircleGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  setCircleWrapper: {
    alignItems: 'center',
    position: 'relative',
  },
  setCircleLabel: {
    color: '#9CA3AF',
    fontSize: 11,
    marginBottom: 4,
  },
  setCircleButton: {
    borderWidth: 2,
    borderColor: '#1F2937',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#111827',
  },
  setCircleButtonCompleted: {
    borderColor: '#10B981',
    backgroundColor: '#064E3B',
  },
  setCircleButtonFailed: {
    borderColor: '#EF4444',
    backgroundColor: '#7F1D1D',
  },
  setCircleButtonSkipped: {
    borderColor: '#374151',
    backgroundColor: '#1F2937',
    opacity: 0.5,
  },
  setCircleButtonActive: {
    borderColor: '#F59E0B',
  },
  setCircleButtonEditing: {
    borderColor: '#FCD34D',
    borderWidth: 3,
  },
  setCircleReps: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '800',
  },
  setCircleRepsFailed: {
    color: '#FCA5A5',
  },
  setCircleWeight: {
    color: '#D1D5DB',
    fontSize: 12,
    marginTop: 2,
  },
  editBadge: {
    marginTop: 6,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FCD34D',
  },
  intensityRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  intensityChip: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B1324',
  },
  intensityChipSelected: {
    borderColor: '#27AE60',
    backgroundColor: '#052818',
  },
  intensityChipText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  intensityChipTextSelected: {
    color: '#BBF7D0',
  },
  intensityHelper: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 8,
  },
  notesInput: {
    minHeight: 120,
    backgroundColor: '#0B1220',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 16,
    color: '#F3F4F6',
    textAlignVertical: 'top',
  },
  wearableRow: {
    flexDirection: 'row',
    gap: 12,
  },
  wearableInputGroup: {
    flex: 1,
  },
  wearableLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 6,
  },
  wearableInput: {
    backgroundColor: '#0B1220',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1F2937',
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#F3F4F6',
    fontSize: 14,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 32,
  },
  emptyTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '600',
  },
  emptySubtitle: {
    color: '#9CA3AF',
    marginTop: 8,
    textAlign: 'center',
  },
  restTimerCard: {
    marginTop: 12,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B162A',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  restTimerLeft: {
    flex: 1,
  },
  restTimerLabel: {
    color: '#9CA3AF',
    fontSize: 12,
    marginBottom: 4,
  },
  restTimerCountdown: {
    color: '#FCD34D',
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: 1,
  },
  restTimerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    width: 160,
    gap: 6,
  },
  restTimerGridButton: {
    width: 77,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  restTimerPrimary: {
    borderColor: '#2563EB',
    backgroundColor: '#1E3A8A',
  },
  restTimerDanger: {
    borderColor: '#EF4444',
    backgroundColor: '#7F1D1D',
  },
  restTimerControlText: {
    color: '#F9FAFB',
    fontSize: 13,
    fontWeight: '700',
  },
  restCompleteBanner: {
    marginTop: 10,
    backgroundColor: '#14532D',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#166534',
  },
  restCompleteText: {
    color: '#BBF7D0',
    fontSize: 12,
    flex: 1,
  },
  restCompleteDismiss: {
    color: '#DCFCE7',
    fontSize: 12,
    fontWeight: '600',
    marginLeft: 12,
  },
  alertDock: {
    padding: 16,
    borderTopWidth: 1,
    borderColor: '#111827',
    backgroundColor: '#050607',
    zIndex: 200,
  },
  alertDockHeader: {
    marginBottom: 8,
  },
  alertDockTitle: {
    color: '#F9FAFB',
    fontSize: 14,
    fontWeight: '700',
  },
  alertDockHelper: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 4,
  },
  alertCheckbox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  alertCheckboxChecked: {},
  alertCheckboxBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: 'transparent',
  },
  alertCheckboxBoxChecked: {
    backgroundColor: '#FCD34D',
    borderColor: '#FCD34D',
  },
  alertCheckboxLabel: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  fabContainer: {
    position: 'absolute',
    right: 24,
    bottom: 150,
    alignItems: 'flex-end',
    gap: 12,
  },
  fabButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#27AE60',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    elevation: 8,
  },
  fabButtonIcon: {
    color: '#04120B',
    fontSize: 32,
    fontWeight: '700',
  },
  fabMenu: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E2A3F',
    gap: 8,
  },
  fabMenuButton: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: '#111C30',
  },
  fabMenuButtonText: {
    color: '#F8FAFC',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  fabMenuDanger: {
    backgroundColor: '#3F1C1C',
  },
  setModalOverlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  setModalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  setModalCard: {
    width: '88%',
    maxWidth: 420,
    backgroundColor: '#0B1220',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  setModalHeader: {
    marginBottom: 6,
  },
  setModalEyebrow: {
    color: '#93C5FD',
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  setModalTitle: {
    color: '#F9FAFB',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  setModalSubtitle: {
    color: '#9CA3AF',
    fontSize: 13,
    marginTop: 8,
    marginBottom: 20,
  },
  setModalMetricRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
  },
  setModalMetric: {
    flex: 1,
    minWidth: 140,
    gap: 8,
  },
  setModalMetricLabel: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  setModalControls: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#050910',
  },
  setModalButton: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  setModalButtonText: {
    color: '#F9FAFB',
    fontSize: 20,
    fontWeight: '700',
  },
  setModalValue: {
    minWidth: 72,
    textAlign: 'center',
    color: '#FCD34D',
    fontSize: 20,
    fontWeight: '800',
  },
  setModalActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  setModalActionButton: {
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#374151',
    backgroundColor: '#111827',
  },
  setModalResetButton: {},
  setModalCloseButton: {
    borderColor: '#2563EB',
    backgroundColor: '#1E3A8A',
  },
  setModalActionText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
  pickerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    justifyContent: 'center',
    padding: 24,
  },
  pickerBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  pickerCard: {
    backgroundColor: '#0B1220',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#1F2937',
    maxHeight: '80%',
  },
  pickerTitle: {
    color: '#F9FAFB',
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 16,
  },
  pickerScroll: {
    maxHeight: 360,
  },
  pickerScrollContent: {
    gap: 12,
  },
  pickerEmptyText: {
    color: '#9CA3AF',
  },
  pickerProgramItem: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1F2937',
    padding: 12,
    backgroundColor: '#0E1728',
    gap: 10,
  },
  pickerProgramItemSelected: {
    borderColor: '#2563EB',
  },
  pickerProgramHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  pickerProgramName: {
    color: '#F9FAFB',
    fontSize: 16,
    fontWeight: '700',
  },
  pickerProgramMeta: {
    color: '#9CA3AF',
    fontSize: 12,
    marginTop: 4,
  },
  pickerProgramIndicator: {
    color: '#93C5FD',
    fontSize: 12,
  },
  pickerDayRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  pickerDayChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
    backgroundColor: '#0B1424',
  },
  pickerDayChipSelected: {
    borderColor: '#27AE60',
    backgroundColor: '#052818',
  },
  pickerDayChipText: {
    color: '#E5E7EB',
    fontSize: 13,
  },
  pickerDayChipTextSelected: {
    color: '#BBF7D0',
    fontWeight: '700',
  },
  pickerCloseButton: {
    marginTop: 16,
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1F2937',
  },
  pickerCloseText: {
    color: '#E5E7EB',
    fontSize: 13,
    fontWeight: '600',
  },
});
