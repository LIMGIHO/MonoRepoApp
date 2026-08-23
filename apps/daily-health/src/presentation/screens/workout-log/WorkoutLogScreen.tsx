import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  UIManager,
  AppState,
  Platform,
  View,
  Vibration,
  findNodeHandle,
  useWindowDimensions,
} from 'react-native';
// @ts-ignore
import PipAndroid from 'pip-android';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Audio } from 'expo-av';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import * as Speech from 'expo-speech';

import { useProgramContext } from '../../../application/contexts/ProgramContext';
import { useWorkoutLogContext } from '../../../application/contexts/WorkoutLogContext';
import { usePremiumContext } from '../../../application/contexts/PremiumContext';
import type { ExerciseMetricType, ProgramDay } from '../../../domain/entities/program';
import type { PerceivedIntensity, WorkoutExerciseLog, WorkoutSessionLog, WorkoutSetLog } from '../../../domain/entities/workoutLog';
import { RootStackParamList } from '../../navigation/types';
import { createId } from '../../../utils/id';
import DateSelector from './components/DateSelector';
import ExerciseLogCard from './components/ExerciseLogCard';
import IntensitySelector from './components/IntensitySelector';
import { NumericStepper } from '../../components/NumericStepper';
import RestTimerDock from './components/RestTimerDock';
import SessionStats from './components/SessionStats';
import DayPickerModal from './modals/DayPickerModal';
import ProgramPickerModal from './modals/ProgramPickerModal';
import SetAdjustModal from './modals/SetAdjustModal';
import ChangeSessionDateModal from './modals/ChangeSessionDateModal';
import ChoiceModal, { type ChoicePrompt } from './modals/ChoiceModal';
import PreviousSessionModal from './modals/PreviousSessionModal';
import { shiftSessionToDate } from '../../../domain/sessionDate';
import { formatSecondsAsClock } from '../../../domain/timeFormat';
import { findPreviousExerciseRecords } from '../../../domain/previousRecords';
import { useRestTimer } from './hooks/useRestTimer';
import { useSessionPlanner } from './hooks/useSessionPlanner';
import styles from './styles';
import { INTENSITY_LABELS, INTENSITY_OPTIONS } from './utils/constants';
import { makeSetKey, formatDisplayDate, formatCountdown, formatDurationLabel, formatTimeHM } from './utils/helpers';
import type { EditingSetState, SetCircleLayout } from './types';
import { FALLBACK_SET_CIRCLE_LAYOUT } from './setCircleLayout';
import { getWorkoutCardMargins } from './workoutCardLayout';
import SwipeableTabContainer from '../../components/SwipeableTabContainer';
import { resolveImageKeyFromPreset } from '../../../domain/exerciseImageKeys';
import CoachMarksOverlay, { type CoachMarkStep } from '../../components/CoachMarksOverlay';
import { useNonPremiumRewarded } from '../../../infrastructure/ads/useNonPremiumRewarded';
import {
  buildFiveThreeOneSessionPlan,
  getFiveThreeOneAssistanceProgressionMode,
  getFiveThreeOneMainLiftFailure,
  getFiveThreeOneSessionStatusLabel,
  isFiveThreeOneProtocolManagedExercise,
  reduceFiveThreeOneTrainingMax,
  requiresFiveThreeOneTrainingMax,
  setFiveThreeOneAssistanceProgressionMode,
} from '../../../domain/programProtocols/fiveThreeOne';
import {
  isStrongLiftsFiveByFiveProgram,
  requiresStrongLiftsStartingWeights,
} from '../../../domain/programProtocols/strongLiftsFiveByFive';

type Props = NativeStackScreenProps<RootStackParamList, 'WorkoutLog'>;
const REST_VIBRATION_OPTIONS = [3000, 5000, 10000] as const;
const VIBRATION_STORAGE_KEY = 'daily-health/rest-vibration-duration';
const ALARM_SOUND_STORAGE_KEY = 'daily-health/alarm-sound-enabled';
const ALARM_VOLUME_STORAGE_KEY = 'daily-health/alarm-volume';
const WORKOUT_COACH_KEY = 'daily-health/workout-coach-seen';
const WORKOUT_COACH_IN_SESSION_KEY = 'daily-health/workout-coach-in-session-seen';
const ACTIVE_TIME_SET_STORAGE_KEY = 'daily-health/active-time-set';
const PREP_COUNTDOWN_SECONDS = 5;
const PREP_COUNTDOWN_WORDS: Record<number, string> = {
  5: 'five',
  4: 'four',
  3: 'three',
  2: 'two',
  1: 'one',
};
const REST_ALARM_ASSET = require('../../../../assets/rest-alarm-backup.wav');
const WORKOUT_KEEP_AWAKE_TAG = 'daily-health/workout-log';

type NextTarget = { exerciseId: string; setId: string } | null;
type ActiveTimeSetState = {
  sessionId: string;
  exerciseId: string;
  setId: string;
  exerciseName: string;
  remaining: number;
  duration: number;
  phaseEndsAt: number;
  isPreparing?: boolean;
};
type AddExerciseMetricMode = 'weight' | 'reps' | 'time';

const CHIP_OPTIONS = {
  sets: [1, 2, 3, 4, 5],
  reps: [10, 12, 15, 30, 60],
  time: [10, 20, 30, 45, 60],
  weight: [0, 10, 20, 30, 40],
};

const resolveRemainingSeconds = (phaseEndsAt: number): number =>
  Math.max(0, Math.ceil((phaseEndsAt - Date.now()) / 1000));

const normalizeRestoredTimeSet = (stored: ActiveTimeSetState): ActiveTimeSetState => {
  if (stored.isPreparing) {
    const prepRemaining = resolveRemainingSeconds(stored.phaseEndsAt);
    if (prepRemaining > 0) {
      return { ...stored, remaining: prepRemaining, isPreparing: true };
    }
    const carriedMainRemaining = Math.max(
      0,
      stored.duration - Math.floor((Date.now() - stored.phaseEndsAt) / 1000)
    );
    return {
      ...stored,
      isPreparing: false,
      remaining: carriedMainRemaining,
      phaseEndsAt: Date.now() + carriedMainRemaining * 1000,
    };
  }

  const mainRemaining = resolveRemainingSeconds(stored.phaseEndsAt);
  return { ...stored, remaining: mainRemaining, isPreparing: false };
};

const WorkoutSessionSummary = ({
  session,
  onUndoCompletion,
  onResetSession,
}: {
  session: WorkoutSessionLog;
  onUndoCompletion: () => void;
  onResetSession?: () => void;
}) => (
  <View style={styles.section}>
    <Text style={styles.sectionLabel}>세션 상태</Text>
    <View style={styles.sessionStatusRow}>
      <View style={styles.sessionStatusLeft}>
        <View
          style={[
            styles.sessionStatusBadge,
            session.status === 'completed' && styles.sessionStatusCompleted,
            session.status === 'aborted' && styles.sessionStatusAborted,
          ]}
        >
          <Text style={styles.sessionStatusText}>
            {session.status === 'completed' && '완료된 세션'}
            {session.status === 'aborted' && '중단된 세션'}
            {session.status === 'in-progress' && '진행 중'}
          </Text>
        </View>
        {session.status === 'completed' && session.perceivedIntensity ? (
          <View style={styles.sessionIntensityBadge}>
            <Text style={styles.sessionIntensityLabel}>오늘 강도</Text>
            <Text style={styles.sessionIntensityValue}>{INTENSITY_LABELS[session.perceivedIntensity]}</Text>
          </View>
        ) : null}
      </View>
      {session.status === 'completed' ? (
        <Pressable style={styles.undoButton} onPress={onUndoCompletion}>
          <Text style={styles.undoButtonText}>완료 취소</Text>
        </Pressable>
      ) : null}
      {onResetSession ? (
        <Pressable style={styles.resetSessionButton} onPress={onResetSession}>
          <Text style={styles.resetSessionText}>세트 다시 불러오기</Text>
        </Pressable>
      ) : null}
    </View>
    <SessionStats session={session} />
    <View style={styles.statSummaryRow}>
      <View style={styles.statSummaryCard}>
        <Text style={styles.statSummaryLabel}>총 볼륨</Text>
        <Text style={styles.statSummaryValue}>{session.stats.totalVolumeKg.toFixed(1)}kg</Text>
      </View>
      <View style={styles.statSummaryCard}>
        <Text style={styles.statSummaryLabel}>완료 세트</Text>
        <Text style={styles.statSummaryValue}>
          {session.stats.completedSets}/{session.stats.totalSets}
        </Text>
      </View>
    </View>
    <Text style={styles.sessionHelperText}>
      {session.status === 'in-progress'
        ? '오른쪽 아래 ▶ 버튼으로 다음 세트를 빠르게 완료하세요.'
        : '강도 기록과 메모로 오늘 세션을 정리해보세요.'}
    </Text>
  </View>
);

export const WorkoutLogScreen: React.FC<Props> = ({ route, navigation }) => {
  const { programs, presets, updateProgram } = useProgramContext();
  const { sessions, startSession, updateSession, completeSession, resumeSession, abortSession, getSessionFor, deleteSessionById } =
    useWorkoutLogContext();
  const { isActivePremium } = usePremiumContext();
  const { showIfEligible: showRewarded } = useNonPremiumRewarded();
  const routeProgramId = route.params?.programId ?? null;
  const routeDayId = route.params?.dayId ?? null;
  const routeDate = route.params?.date ?? null;
  const {
    todayKey,
    selectedProgramId,
    setSelectedProgramId,
    selectedProgram,
    orderedDays,
    selectedDayId,
    setSelectedDayId,
    selectedDay,
    selectedDate,
    setSelectedDate,
    todayInProgressSession,
    todayCompletedSession,
    pendingPastSession,
    latestCompletedSession,
    resolveNextDayId,
    sessionForSelectedDate,
  } = useSessionPlanner({
    programs,
    sessions,
    routeProgramId,
    routeDayId,
    routeDate,
  });
  const defaultRestSeconds = selectedProgram?.settings?.rest?.defaultSeconds ?? 90;

  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const resolveTabNavigation = (nav: any) => {
    let cursor = nav;
    for (let i = 0; i < 3; i += 1) {
      const routeNames = cursor?.getState?.()?.routeNames;
      if (Array.isArray(routeNames) && routeNames.includes('Home')) {
        return cursor;
      }
      cursor = cursor?.getParent?.();
    }
    return nav;
  };
  const tabNavigation = resolveTabNavigation(navigation as any);
  const setCircleLayout: SetCircleLayout = FALLBACK_SET_CIRCLE_LAYOUT;

  const allExerciseNames = useMemo(() => {
    const names = new Set<string>(['런닝']);
    programs.forEach((p) => p.days.forEach((d) => d.exercises.forEach((e) => names.add(e.name))));
    return Array.from(names).sort();
  }, [programs]);

  const scrollRef = useRef<ScrollView | null>(null);
  const setRefs = useRef<Record<string, View | null>>({});
  const headerProgramButtonRef = useRef<View | null>(null);
  const startSessionButtonRef = useRef<View | null>(null);
  const firstSetCircleButtonRef = useRef<View | null>(null);
  const firstSetWeightButtonRef = useRef<View | null>(null);
  const completeNextButtonRef = useRef<View | null>(null);
  const dayInfoLeftRef = useRef<View | null>(null);
  const addExerciseButtonRef = useRef<View | null>(null);
  const intensitySelectorRef = useRef<View | null>(null);
  const timerSettingsRef = useRef<View | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [isScrolling, setIsScrolling] = useState(false);
  const [pendingCoachIndex, setPendingCoachIndex] = useState<number | null>(null);
  const [alarmSoundEnabled, setAlarmSoundEnabled] = useState(true);
  const [alarmVolume, setAlarmVolume] = useState(1);
  const [editingSet, setEditingSet] = useState<EditingSetState>(null);
  const [selectedIntensity, setSelectedIntensity] = useState<PerceivedIntensity | null>(null);
  const [isCompletingSession, setIsCompletingSession] = useState(false);
  const [programPickerVisible, setProgramPickerVisible] = useState(false);
  const [dayPickerVisible, setDayPickerVisible] = useState(false);
  const [dateChangeSession, setDateChangeSession] = useState<WorkoutSessionLog | null>(null);
  const [choicePrompt, setChoicePrompt] = useState<ChoicePrompt | null>(null);
  const [previousRecordsFocusId, setPreviousRecordsFocusId] = useState<string | null>(null);
  const [restVibrationDuration, setRestVibrationDuration] = useState<number>(REST_VIBRATION_OPTIONS[1]);
  const lastPipAlarmAtRef = useRef(0);
  const consumeRecentPipAlarm = useCallback((windowMs = 8000) => {
    if (Platform.OS !== 'android') {
      return false;
    }
    const now = Date.now();
    if (now - lastPipAlarmAtRef.current < windowMs) {
      lastPipAlarmAtRef.current = 0;
      try {
        PipAndroid?.getAndClearLastAlarmAt?.();
      } catch {
        // ignore
      }
      return true;
    }
    try {
      // 네이티브가 이미 울렸으면(lastAlarmAt 세팅) 경과 시간과 무관하게 중복으로 본다.
      // 시간창에 의존하면 PiP에 오래 머문 뒤 복귀할 때 JS 알람이 중복 발화한다.
      const lastAlarmAt = PipAndroid?.getAndClearLastAlarmAt?.();
      if (typeof lastAlarmAt === 'number') {
        lastPipAlarmAtRef.current = 0;
        return true;
      }
    } catch {
      // ignore
    }
    return false;
  }, []);
  const restTimer = useRestTimer(alarmSoundEnabled, restVibrationDuration, alarmVolume, {
    consumeExternalAlarm: consumeRecentPipAlarm,
  });
  const completionPromptShownRef = useRef(false);
  const lastCompletionPromptTimeRef = useRef(0);
  const isCompletingSessionRef = useRef(false);
  const pendingPromptShownRef = useRef<string | null>(null);
  const mismatchPromptShownRef = useRef(false);
  const warmupUsedSessionsRef = useRef<Record<string, boolean>>({});
  const lastSelectedSetRef = useRef<NextTarget>(null);
  const [addExerciseVisible, setAddExerciseVisible] = useState(false);
  const [newExerciseName, setNewExerciseName] = useState('');
  const [newExerciseSets, setNewExerciseSets] = useState(3);
  const [newExerciseReps, setNewExerciseReps] = useState(10);
  const [newExerciseWeight, setNewExerciseWeight] = useState(0);
  const [newExerciseMetricType, setNewExerciseMetricType] = useState<AddExerciseMetricMode>('weight');
  const [activeTimeSet, setActiveTimeSet] = useState<ActiveTimeSetState | null>(null);
  const timeSetIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [coachVisible, setCoachVisible] = useState(false);
  const [coachIndex, setCoachIndex] = useState(0);
  const [coachOverlayVersion, setCoachOverlayVersion] = useState(0);
  const [completeWithTimeModalVisible, setCompleteWithTimeModalVisible] = useState(false);
  const [completionIntensityModalVisible, setCompletionIntensityModalVisible] = useState(false);
  const [manualFinishTime, setManualFinishTime] = useState('');
  const activeSession = useMemo(() => {
    const anySessionOnDate = sessions.find((session) => session.date === selectedDate);
    if (!selectedProgram || !selectedDayId) {
      return anySessionOnDate ?? undefined;
    }
    // First try to get session from the currently selected program
    const sessionFromCurrentProgram = getSessionFor(selectedProgram.id, selectedDayId, selectedDate);
    if (sessionFromCurrentProgram) {
      return sessionFromCurrentProgram;
    }
    // If no session from current program, check if ANY session exists on this date
    return anySessionOnDate;
  }, [getSessionFor, selectedDate, selectedDayId, selectedProgram, sessions]);
  const sessionId = activeSession?.id ?? null;

  useEffect(() => {
    if (
      !activeSession ||
      activeSession.status !== 'in-progress' ||
      activeSession.protocolSession?.kind !== 'five-three-one' ||
      !selectedProgram ||
      !selectedDay
    ) {
      return;
    }
    const plan = buildFiveThreeOneSessionPlan({ program: selectedProgram, day: selectedDay, sessions });
    if (!plan) return;
    const priorSession = sessions
      .filter(
        (session) =>
          session.id !== activeSession.id &&
          session.programId === activeSession.programId &&
          session.dayId === activeSession.dayId &&
          session.status === 'completed' &&
          (session.startedAt ?? 0) < activeSession.startedAt
      )
      .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0];
    if (!priorSession) return;

    let changed = false;
    const exerciseLogs = activeSession.exerciseLogs.map((exercise) => {
      const previous = priorSession.exerciseLogs.find((candidate) => candidate.programExerciseId === exercise.programExerciseId);
      const shouldAdvance =
        !isFiveThreeOneProtocolManagedExercise(plan, exercise.programExerciseId) &&
        exercise.progression?.assistanceMode === 'tm' &&
        exercise.weightIncrementKg != null &&
        exercise.weightIncrementKg > 0 &&
        previous &&
        previous.setLogs.every((set) => set.status === 'completed' && set.actualReps >= set.targetReps) &&
        exercise.setLogs.every((set) => set.status === 'pending');
      if (!shouldAdvance) return exercise;
      const nextWeights = previous.setLogs.map((set) => Math.round((set.actualWeightKg + (exercise.weightIncrementKg ?? 0)) * 10) / 10);
      if (exercise.setLogs.every((set, index) => set.targetWeightKg === (nextWeights[index] ?? nextWeights[0]))) return exercise;
      changed = true;
      return {
        ...exercise,
        setLogs: exercise.setLogs.map((set, index) => ({
          ...set,
          targetWeightKg: nextWeights[index] ?? nextWeights[0],
          actualWeightKg: nextWeights[index] ?? nextWeights[0],
        })),
      };
    });
    if (changed) {
      updateSession(activeSession.id, (session) => ({ ...session, exerciseLogs }));
    }
  }, [activeSession, selectedDay, selectedProgram, sessions, updateSession]);
  const fiveThreeOneSessionStatus =
    activeSession?.protocolSession?.kind === 'five-three-one'
      ? getFiveThreeOneSessionStatusLabel(activeSession.protocolSession)
      : null;

  const handleConfirmSessionDateChange = useCallback(
    async (nextDateKey: string) => {
      const target = dateChangeSession;
      setDateChangeSession(null);
      if (!target) {
        return;
      }
      await updateSession(target.id, (session) => shiftSessionToDate(session, nextDateKey));
      // 옮긴 날짜로 화면도 같이 이동해 결과를 바로 확인할 수 있게 한다.
      setSelectedDate(nextDateKey);
    },
    [dateChangeSession, setSelectedDate, updateSession]
  );

  // 진행 중일 때만 1초마다 갱신해 상단 요약의 수행 시간이 실제로 흐르게 한다.
  const [sessionNowTick, setSessionNowTick] = useState(() => Date.now());
  useEffect(() => {
    if (activeSession?.status !== 'in-progress') {
      return;
    }
    const timer = setInterval(() => setSessionNowTick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [activeSession?.status]);

  const sessionQuickStats = useMemo(() => {
    if (!activeSession) {
      return null;
    }
    const endMs = activeSession.endedAt ?? (activeSession.status === 'in-progress' ? sessionNowTick : null);
    const durationSeconds =
      endMs != null ? Math.max(0, Math.round((endMs - activeSession.startedAt) / 1000)) : 0;
    return {
      start: formatTimeHM(activeSession.startedAt),
      duration: durationSeconds > 0 ? formatSecondsAsClock(durationSeconds) : '-',
      volume: `${Math.round(activeSession.stats.totalVolumeKg)}kg`,
      sets: `${activeSession.stats.completedSets}/${activeSession.stats.totalSets}`,
    };
  }, [activeSession, sessionNowTick]);

  useEffect(() => {
    if (activeSession?.status !== 'in-progress') {
      deactivateKeepAwake(WORKOUT_KEEP_AWAKE_TAG).catch(() => { });
      return;
    }

    activateKeepAwakeAsync(WORKOUT_KEEP_AWAKE_TAG).catch((error) => {
      console.warn('[WorkoutLog] Failed to activate keep-awake', error);
    });

    return () => {
      deactivateKeepAwake(WORKOUT_KEEP_AWAKE_TAG).catch(() => { });
    };
  }, [activeSession?.status]);

  const warmupCandidateExercise = useMemo(() => {
    if (!activeSession || activeSession.status !== 'in-progress') {
      return null;
    }
    const firstExercise = activeSession.exerciseLogs?.[0];
    if (!firstExercise) {
      return null;
    }
    const firstSet = firstExercise.setLogs?.[0];
    if (!firstSet || firstSet.status !== 'pending') {
      return null;
    }
    return firstExercise;
  }, [activeSession]);

  const handleStartWarmupRest = useCallback(() => {
    if (!warmupCandidateExercise || !sessionId) {
      return;
    }
    const warmupSetId = warmupCandidateExercise.setLogs[0]?.id ?? `warmup-${warmupCandidateExercise.id}`;
    restTimer.startRestTimer(warmupCandidateExercise, warmupSetId, defaultRestSeconds);
    warmupUsedSessionsRef.current[sessionId] = true;
  }, [defaultRestSeconds, sessionId, restTimer, warmupCandidateExercise]);

  const showWarmupPrompt = Boolean(
    warmupCandidateExercise && !restTimer.restTimer && sessionId && !warmupUsedSessionsRef.current[sessionId]
  );

  const coachSteps = useMemo<CoachMarkStep[]>(() => {
    if (!activeSession) return [];
    const hasExercises = (activeSession.exerciseLogs?.length ?? 0) > 0;
    if (!hasExercises) return [];

    const allSteps: CoachMarkStep[] = [
      {
        id: 'change-program',
        title: '운동 변경',
        description: '운동변경 버튼으로 다른 운동을 선택 할 수 있어요.',
        targetRef: headerProgramButtonRef as React.RefObject<View>,
        placement: 'bottom',
      },
      {
        id: 'change-split',
        title: '분할 변경',
        description: '오늘 분할을 눌러서 분할 내용을 바꿀 수 있어요.',
        targetRef: dayInfoLeftRef as React.RefObject<View>,
        placement: 'bottom',
      },
      {
        id: 'set-quick-tap',
        title: '세트 빠른 입력',
        description:
          '원형 버튼을 빠르게 눌러 바로 기록할 수 있어요. 1회 터치: 완료, 2회 터치: 수행수량 -1, 3회 터치: 수행수량 -2',
        targetRef: firstSetCircleButtonRef as React.RefObject<View>,
        placement: 'bottom',
      },
      {
        id: 'set-long-press',
        title: '세트 길게 누르기',
        description:
          '세트 원형 버튼을 길게 누르면 해당 세트의 상세 설정 창이 열려요. 목표/실제 기록을 수정하거나 상태를 정리할 수 있어요.',
        targetRef: firstSetCircleButtonRef as React.RefObject<View>,
        placement: 'bottom',
      },
      {
        id: 'plate-touch-detail',
        title: '무게(원판) 상세 설정',
        description:
          '무게 표시 영역을 터치하면 같은 상세 설정으로 이동해요. 원판 계산을 보면서 중량을 조정하거나 필요 시 운동을 초기화할 수 있어요.',
        targetRef: firstSetWeightButtonRef as React.RefObject<View>,
        placement: 'bottom',
      },
      {
        id: 'add-exercise',
        title: '자유 운동 추가',
        description: '추가로 운동을 더하려면 자유운동 추가를 선택하세요.',
        targetRef: addExerciseButtonRef as React.RefObject<View>,
        placement: 'top',
      },
      {
        id: 'finish-session',
        title: '오늘 운동 마무리',
        description: '모든 세트를 완료했거나 강도를 선택하면 세션 완료 안내가 떠요. ‘세션 완료’를 누르면 오늘 운동이 마무리돼요.',
        targetRef: intensitySelectorRef as React.RefObject<View>,
        placement: 'top',
      },
      {
        id: 'alarm-settings',
        title: '알람 설정',
        description: '알람 발생하는 부분의 톱니바퀴를 눌러 알람음과 진동시간을 상세하게 설정할 수 있어요.',
        targetRef: timerSettingsRef as React.RefObject<View>,
        placement: 'top',
      },
    ];

    // Filter out steps that don't apply to current session state
    return allSteps.filter(step => {
      // Skip add-exercise step if session is not in-progress
      if (step.id === 'add-exercise' && activeSession.status !== 'in-progress') {
        return false;
      }
      if (step.id === 'finish-session' && activeSession.status === 'aborted') {
        return false;
      }
      return true;
    });
  }, [activeSession?.exerciseLogs?.length, activeSession?.id, activeSession?.status]);

  const latestCompletedSameDay = useMemo(() => {
    if (!selectedProgram || !selectedDay) return null;
    return [...sessions]
      .filter(
        (session) =>
          session.programId === selectedProgram.id && session.dayId === selectedDay.id && session.status === 'completed'
      )
      .sort((a, b) => (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0))[0] ?? null;
  }, [selectedDay, selectedProgram, sessions]);

  // 지금 보고 있는 세션은 빼고, 같은 분할에서 마지막으로 끝낸 세션을 직전 기록으로 삼는다.
  const previousSessionForDay = useMemo(() => {
    if (!selectedProgram || !selectedDay) return null;
    return (
      [...sessions]
        .filter(
          (session) =>
            session.programId === selectedProgram.id &&
            session.dayId === selectedDay.id &&
            session.status === 'completed' &&
            session.id !== sessionId
        )
        .sort((a, b) => (b.endedAt ?? b.startedAt ?? 0) - (a.endedAt ?? a.startedAt ?? 0))[0] ?? null
    );
  }, [selectedDay, selectedProgram, sessionId, sessions]);

  const playPrepBeep = useCallback(async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });
      const { sound } = await Audio.Sound.createAsync(
        REST_ALARM_ASSET,
        { shouldPlay: true, volume: 0.35 }
      );
      sound.setOnPlaybackStatusUpdate((status) => {
        if (!status.isLoaded || !status.didJustFinish) {
          return;
        }
        sound.unloadAsync().catch(() => { });
      });
    } catch (error) {
      console.warn('[WorkoutLog] Failed to play prep beep', error);
    }
  }, []);

  const playPrepCountdownCue = useCallback(
    async (remaining: number) => {
      const cue = PREP_COUNTDOWN_WORDS[remaining];
      if (!cue) {
        return;
      }

      try {
        Speech.stop();
        Speech.speak(cue, {
          language: 'en-US',
          pitch: 1.0,
          rate: 0.95,
        });
        return;
      } catch {
        // Fallback to short beep when speech module is unavailable.
      }

      await playPrepBeep();
    },
    [playPrepBeep]
  );

  useEffect(() => {
    if (!activeTimeSet) {
      if (timeSetIntervalRef.current) {
        clearInterval(timeSetIntervalRef.current);
        timeSetIntervalRef.current = null;
      }
      return;
    }
    if (timeSetIntervalRef.current) {
      clearInterval(timeSetIntervalRef.current);
    }
    timeSetIntervalRef.current = setInterval(() => {
      setActiveTimeSet((prev) => {
        if (!prev) {
          return null;
        }
        if (prev.isPreparing) {
          const prepRemaining = resolveRemainingSeconds(prev.phaseEndsAt);
          if (prepRemaining <= 0) {
            // 준비 끝, 본 타이머 시작
            return {
              ...prev,
              isPreparing: false,
              remaining: prev.duration,
              phaseEndsAt: Date.now() + prev.duration * 1000,
            };
          }
          if (prepRemaining === prev.remaining) {
            return prev;
          }
          return { ...prev, remaining: prepRemaining };
        }
        const mainRemaining = resolveRemainingSeconds(prev.phaseEndsAt);
        if (mainRemaining === prev.remaining) {
          return prev;
        }
        return { ...prev, remaining: mainRemaining };
      });
    }, 1000);
    return () => {
      if (timeSetIntervalRef.current) {
        clearInterval(timeSetIntervalRef.current);
        timeSetIntervalRef.current = null;
      }
    };
  }, [activeTimeSet?.exerciseId, activeTimeSet?.setId]);

  useEffect(() => {
    if (!activeTimeSet?.isPreparing) {
      return;
    }
    if (activeTimeSet.remaining < 1 || activeTimeSet.remaining > PREP_COUNTDOWN_SECONDS) {
      return;
    }
    void playPrepCountdownCue(activeTimeSet.remaining);
  }, [activeTimeSet?.exerciseId, activeTimeSet?.isPreparing, activeTimeSet?.remaining, activeTimeSet?.setId, playPrepCountdownCue]);



  useEffect(() => {
    lastSelectedSetRef.current = null;
  }, [sessionId]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'in-progress') {
      setActiveTimeSet(null);
    }
  }, [activeSession?.id, activeSession?.status]);

  useEffect(() => {
    AsyncStorage.getItem(ACTIVE_TIME_SET_STORAGE_KEY)
      .then((stored) => {
        if (!stored) {
          return;
        }
        const parsed = JSON.parse(stored) as ActiveTimeSetState;
        if (!parsed?.sessionId || !parsed?.exerciseId || !parsed?.setId) {
          return;
        }
        setActiveTimeSet(normalizeRestoredTimeSet(parsed));
      })
      .catch((error) => {
        console.warn('[WorkoutLog] Failed to restore active time set', error);
      });
  }, []);

  useEffect(() => {
    if (!activeTimeSet) {
      AsyncStorage.removeItem(ACTIVE_TIME_SET_STORAGE_KEY).catch(() => { });
      return;
    }
    AsyncStorage.setItem(ACTIVE_TIME_SET_STORAGE_KEY, JSON.stringify(activeTimeSet)).catch(() => { });
  }, [activeTimeSet]);

  useEffect(() => {
    if (!activeTimeSet?.sessionId || !sessionId) {
      return;
    }
    if (activeTimeSet.sessionId === sessionId) {
      return;
    }
    setActiveTimeSet(null);
  }, [activeTimeSet?.sessionId, sessionId]);

  useEffect(() => {
    AsyncStorage.getItem(VIBRATION_STORAGE_KEY)
      .then((stored) => {
        if (!stored) {
          return;
        }
        const parsed = Number.parseInt(stored, 10);
        if (REST_VIBRATION_OPTIONS.includes(parsed as any)) {
          setRestVibrationDuration(parsed);
        }
      })
      .catch(console.error);

    AsyncStorage.getItem(ALARM_SOUND_STORAGE_KEY)
      .then((stored) => {
        if (stored !== null) {
          setAlarmSoundEnabled(stored === 'true');
        }
      })
      .catch(console.error);

    AsyncStorage.getItem(ALARM_VOLUME_STORAGE_KEY)
      .then((stored) => {
        const parsed = Number.parseFloat(stored ?? '');
        if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
          setAlarmVolume(parsed);
        }
      })
      .catch(console.error);
  }, []);

  const hasPendingSets = useMemo(() => {
    if (!activeSession) {
      return false;
    }
    return activeSession.exerciseLogs.some((exercise) => exercise.setLogs.some((set) => set.status !== 'completed'));
  }, [activeSession]);

  const sessionMatchesProgram = useMemo(() => {
    if (!activeSession || !selectedDay) {
      return true;
    }
    return selectedDay.exercises.every((exercise) => {
      const log = activeSession.exerciseLogs.find((item) => item.programExerciseId === exercise.id);
      if (!log) {
        return false;
      }
      return log.setLogs.length === exercise.sets;
    });
  }, [activeSession, selectedDay]);

  const orderedSelectedProgramDays = orderedDays;
  const oneHandSettings = selectedProgram?.settings.oneHand ?? null;
  const oneHandEnabled = oneHandSettings?.enabled ?? false;
  const preferLeftHand = oneHandEnabled && oneHandSettings?.primaryHand === 'left';
  const workoutCardMargins = useMemo(
    () =>
      getWorkoutCardMargins({
        oneHandEnabled,
        primaryHand: preferLeftHand ? 'left' : 'right',
      }),
    [oneHandEnabled, preferLeftHand]
  );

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
      () => { },
      (_x, y) => {
        const offset = windowHeight ? windowHeight / 2 - 100 : 140;
        scrollView.scrollTo({ y: Math.max(0, y - offset), animated: true });
      }
    );
  }, [windowHeight]);

  const scrollToTarget = useCallback((target: View) => {
    const scrollView = scrollRef.current;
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
      () => { },
      (_x, y) => {
        const offset = 100;
        scrollView.scrollTo({ y: Math.max(0, y - offset), animated: true });
      }
    );
  }, []);

  useLayoutEffect(() => {
    const sessionTitle = activeSession ? `${activeSession.programName} · ${activeSession.dayTitle}` : null;
    navigation.setOptions({
      title:
        sessionTitle ??
        (selectedProgram && selectedDay
          ? `${selectedProgram.name} · ${selectedDay.title}`
          : selectedProgram
            ? selectedProgram.name
            : '운동 기록'),
      headerRight: () =>
        programs.length > 0 ? (
          <Pressable
            ref={headerProgramButtonRef}
            style={styles.headerProgramButton}
            onPress={() => setProgramPickerVisible(true)}
          >
            <Text style={styles.headerProgramButtonText}>운동 변경</Text>
          </Pressable>
        ) : null,
    });
  }, [activeSession, navigation, programs.length, selectedDay?.title, selectedProgram?.name]);

  useEffect(() => {
    if (programs.length === 0) {
      setProgramPickerVisible(false);
      setDayPickerVisible(false);
    }
  }, [programs.length]);

  const handleSelectVibrationDuration = useCallback((value: number) => {
    setRestVibrationDuration(value);
    AsyncStorage.setItem(VIBRATION_STORAGE_KEY, String(value)).catch(console.error);
  }, []);

  const handleSelectAlarmVolume = useCallback((value: number) => {
    setAlarmVolume(value);
    AsyncStorage.setItem(ALARM_VOLUME_STORAGE_KEY, String(value)).catch(console.error);
  }, []);

  const handleAdjustDefaultRestSeconds = useCallback((delta: number) => {
    if (!selectedProgramId) {
      return;
    }
    const current = selectedProgram?.settings?.rest?.defaultSeconds ?? 90;
    const next = Math.min(600, Math.max(15, current + delta));
    const snapped = Math.round(next / 15) * 15;
    updateProgram(selectedProgramId, (program) => ({
      ...program,
      settings: {
        ...program.settings,
        rest: {
          ...program.settings.rest,
          defaultSeconds: snapped,
        },
      },
    }));
  }, [selectedProgram?.settings?.rest?.defaultSeconds, selectedProgramId, updateProgram]);

  const handleCoachNext = useCallback(() => {
    if (coachIndex < coachSteps.length - 1) {
      setPendingCoachIndex(coachIndex + 1);
    } else {
      setCoachVisible(false);
      AsyncStorage.setItem(activeSession ? WORKOUT_COACH_IN_SESSION_KEY : WORKOUT_COACH_KEY, '1').catch(console.error);
    }
  }, [activeSession, coachIndex, coachSteps.length]);

  const handleCoachSkip = useCallback(() => {
    setCoachVisible(false);
    AsyncStorage.setItem(activeSession ? WORKOUT_COACH_IN_SESSION_KEY : WORKOUT_COACH_KEY, '1').catch(console.error);
  }, [activeSession]);

  const handleCoachReplay = useCallback(() => {
    console.log('[Debug] handleCoachReplay called');
    if (!activeSession) {
      Alert.alert('세션을 시작한 후 이용할 수 있어요', '운동 세션을 시작한 다음 다시 시도해 주세요.');
      return;
    }
    const key = WORKOUT_COACH_IN_SESSION_KEY;
    AsyncStorage.removeItem(key).catch(console.error);
    setCoachIndex(0);
    setCoachVisible(true);
    console.log('[Debug] setCoachVisible(true) called, steps:', coachSteps.length);
  }, [activeSession, coachSteps.length]);

  useEffect(() => {
    if (!activeSession) {
      setSelectedIntensity(null);
      return;
    }
    setSelectedIntensity(activeSession.perceivedIntensity ?? null);
  }, [activeSession?.id, activeSession?.perceivedIntensity]);

  useEffect(() => {
    if (!coachVisible || pendingCoachIndex === null) return;
    const step = coachSteps[pendingCoachIndex];
    if (!step) return;

    setIsScrolling(true);
    const timer = setTimeout(() => {
      if (step.id === 'change-program') {
        scrollRef.current?.scrollTo({ y: 0, animated: true });
      } else if (step.id === 'alarm-settings') {
        // No scroll needed
      } else if (step.targetRef.current) {
        scrollToTarget(step.targetRef.current);
      }

      // 스크롤 애니메이션이 얼추 끝난 후 인덱스 변경 및 오버레이 표시
      setTimeout(() => {
        setCoachIndex(pendingCoachIndex);
        setPendingCoachIndex(null);
        setIsScrolling(false);
      }, 500);
    }, 100);

    return () => clearTimeout(timer);
  }, [coachVisible, pendingCoachIndex, coachSteps, scrollToTarget]);

  const tutorialDetailSetTarget = useMemo(() => {
    const firstExercise = activeSession?.exerciseLogs?.[0];
    const firstSet = firstExercise?.setLogs?.[0];
    if (!firstExercise || !firstSet) {
      return null;
    }
    return { exerciseId: firstExercise.id, setId: firstSet.id };
  }, [activeSession?.exerciseLogs, activeSession?.id]);
  const tutorialAutoOpenedSetRef = useRef(false);

  useEffect(() => {
    if (!coachVisible || isScrolling) {
      return;
    }
    const currentStepId = coachSteps[coachIndex]?.id;
    const shouldShowDetail = currentStepId === 'set-long-press' || currentStepId === 'plate-touch-detail';
    if (!shouldShowDetail) {
      if (tutorialAutoOpenedSetRef.current) {
        setEditingSet(null);
        tutorialAutoOpenedSetRef.current = false;
      }
      return;
    }
    if (!tutorialDetailSetTarget) {
      return;
    }
    setEditingSet((prev) => {
      if (prev?.exerciseId === tutorialDetailSetTarget.exerciseId && prev?.setId === tutorialDetailSetTarget.setId) {
        return prev;
      }
      tutorialAutoOpenedSetRef.current = true;
      // SetAdjustModal이 열린 뒤 튜토리얼 오버레이를 재마운트해
      // 진행/건너뛰기 버튼이 항상 최상단에서 동작하도록 보장합니다.
      setCoachOverlayVersion((current) => current + 1);
      return tutorialDetailSetTarget;
    });
  }, [coachIndex, coachSteps, coachVisible, isScrolling, tutorialDetailSetTarget]);

  useEffect(() => {
    if (!coachVisible && tutorialAutoOpenedSetRef.current) {
      setEditingSet(null);
      tutorialAutoOpenedSetRef.current = false;
    }
  }, [coachVisible]);


  const startRestTimer = useCallback(
    (exercise: WorkoutExerciseLog, setId: string, defaultRestSeconds?: number) => {
      restTimer.startRestTimer(exercise, setId, defaultRestSeconds);
    },
    [restTimer]
  );
  const adjustRestTimer = restTimer.adjustRestTimer;
  const restartRestTimer = restTimer.restartRestTimer;
  const skipRestTimer = restTimer.skipRestTimer;
  const dismissRestMessage = restTimer.dismissRestMessage;
  const clearRestNotifications = useCallback(() => {
    skipRestTimer();
    dismissRestMessage();
    if (Platform.OS === 'android') {
      PipAndroid.setSessionActive(false);
      PipAndroid.updatePipState('', null, false, null);
      PipAndroid.setPipActionsEnabled(false);
    }
  }, [dismissRestMessage, skipRestTimer]);

  const resolveDefaultWeightIncrement = useCallback(() => {
    const minPlateWeight = selectedProgram?.settings?.equipment?.minPlateWeight;
    const baseStep = Number.isFinite(minPlateWeight) && (minPlateWeight as number) > 0
      ? (minPlateWeight as number)
      : 0.5;
    return Math.round(baseStep * 2 * 10) / 10;
  }, [selectedProgram?.settings?.equipment?.minPlateWeight]);

  const resetAddExerciseForm = useCallback(() => {
    setNewExerciseName('');
    setNewExerciseSets(3);
    setNewExerciseReps(10);
    setNewExerciseWeight(resolveDefaultWeightIncrement());
    setNewExerciseMetricType('weight');
  }, [resolveDefaultWeightIncrement]);

  const handleOpenAddExerciseModal = useCallback(() => {
    if (activeSession?.status === 'completed') {
      Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
      return;
    }
    resetAddExerciseForm();
    setAddExerciseVisible(true);
  }, [activeSession?.status, resetAddExerciseForm]);

  const handleCloseAddExerciseModal = useCallback(() => {
    setAddExerciseVisible(false);
  }, []);

  const resolveNewExerciseMetricMode = useCallback((name: string): AddExerciseMetricMode => {
    const trimmed = name.trim();
    if (!trimmed) {
      return 'weight';
    }
    const matched = selectedProgram?.days
      .flatMap((day) => day.exercises)
      .find((exercise) => exercise.name === trimmed);
    if (matched?.metricType === 'time') {
      return 'time';
    }
    if (matched?.metricType === 'reps') {
      return 'reps';
    }
    return 'weight';
  }, [selectedProgram?.days]);

  const handleChangeNewExerciseName = useCallback((value: string) => {
    setNewExerciseName(value);
    const nextMode = resolveNewExerciseMetricMode(value);
    setNewExerciseMetricType(nextMode);
    if (nextMode === 'weight') {
      setNewExerciseWeight((prev) => (prev > 0 ? prev : resolveDefaultWeightIncrement()));
      return;
    }
    if (nextMode === 'time' || nextMode === 'reps') {
      setNewExerciseWeight(0);
      return;
    }
  }, [resolveDefaultWeightIncrement, resolveNewExerciseMetricMode]);

  const handleSelectNewExerciseMetricType = useCallback((value: AddExerciseMetricMode) => {
    setNewExerciseMetricType(value);
    if (value === 'weight') {
      setNewExerciseWeight((prev) => (prev > 0 ? prev : resolveDefaultWeightIncrement()));
      return;
    }
    if (value === 'time' || value === 'reps') {
      setNewExerciseWeight(0);
      return;
    }
  }, [resolveDefaultWeightIncrement]);

  const handleConfirmAddExercise = useCallback(() => {
    if (!sessionId) {
      return;
    }
    const currentSession = sessions.find((s) => s.id === sessionId);
    if (!currentSession) {
      return;
    }
    if (currentSession.status === 'completed') {
      Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
      return;
    }
    const trimmedName = newExerciseName.trim();
    if (!trimmedName) {
      Alert.alert('운동 이름이 필요해요', '추가할 운동의 이름을 입력해주세요.');
      return;
    }
    const parsedSets = Math.max(1, Math.min(10, newExerciseSets || 1));
    const parsedReps = Math.max(1, Math.min(newExerciseMetricType === 'time' ? 600 : 50, newExerciseReps || 10));
    const parsedWeight = Math.max(0, Math.round((newExerciseWeight || 0) * 10) / 10);

    // 이름이 일치하는 기존 운동(현재 프로그램) 또는 프리셋을 찾아서 아이콘/기록 기준을 복원한다.
    const templateFromProgram =
      selectedProgram?.days.flatMap((day) => day.exercises).find((ex) => ex.name === trimmedName) ?? null;
    const presetMatch = presets.find((preset) => preset.name === trimmedName) ?? null;
    const metricType: ExerciseMetricType = newExerciseMetricType;
    const shouldUseWeight = metricType === 'weight';
    const imageKey = templateFromProgram?.imageKey ?? (presetMatch ? resolveImageKeyFromPreset(presetMatch.id) : 'custom');

    updateSession(sessionId, (session: WorkoutSessionLog) => {
      const setLogs: WorkoutSetLog[] = Array.from({ length: parsedSets }).map((_, index) => ({
        id: createId('set'),
        setNumber: index + 1,
        targetReps: parsedReps,
        targetWeightKg: shouldUseWeight ? parsedWeight : 0,
        actualReps: parsedReps,
        actualWeightKg: shouldUseWeight ? parsedWeight : 0,
        status: 'pending',
        note: null,
      }));
      const exerciseLog: WorkoutExerciseLog = {
        id: createId('exercise-log'),
        programExerciseId: createId('adhoc-exercise'),
        name: trimmedName,
        notes: null,
        restSeconds: Math.max(1, Math.round(defaultRestSeconds)),
        weightIncrementKg: null,
        imageKey,
        metricType,
        setLogs,
      };
      return {
        ...session,
        exerciseLogs: [...session.exerciseLogs, exerciseLog],
      };
    });
    resetAddExerciseForm();
    setAddExerciseVisible(false);
  }, [
    newExerciseName,
    newExerciseMetricType,
    newExerciseReps,
    newExerciseSets,
    newExerciseWeight,
    presets,
    resetAddExerciseForm,
    selectedProgram?.days,
    sessionId,
    sessions,
    updateSession,
    defaultRestSeconds,
  ]);

  const finalizeTimeSet = useCallback(
    (target: ActiveTimeSetState) => {
      if (!sessionId) {
        return;
      }
      const skipAlarm = consumeRecentPipAlarm();

      if (!skipAlarm) {
        // 타이머 완료 시 진동 발생 (설정에 따라)
        if (restVibrationDuration > 0) {
          Vibration.vibrate(restVibrationDuration);
        }

        // 타이머 완료 시 알람음 발생 (설정에 따라)
        if (alarmSoundEnabled) {
          restTimer.playAlarmSound();
        }
      }

      updateSession(sessionId, (session: WorkoutSessionLog) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exerciseItem: WorkoutExerciseLog) => {
          if (exerciseItem.id !== target.exerciseId) {
            return exerciseItem;
          }
          return {
            ...exerciseItem,
            setLogs: exerciseItem.setLogs.map((setItem: WorkoutSetLog) =>
              setItem.id === target.setId
                ? { ...setItem, status: 'completed', actualReps: setItem.targetReps }
                : setItem
            ),
          };
        }),
      }));
      const exercise = activeSession?.exerciseLogs.find((exerciseItem) => exerciseItem.id === target.exerciseId);
      if (exercise && activeSession?.status === 'in-progress') {
        startRestTimer(exercise, target.setId);
      }
      setActiveTimeSet(null);
    },
    [
      activeSession,
      alarmSoundEnabled,
      consumeRecentPipAlarm,
      restTimer.playAlarmSound,
      restVibrationDuration,
      sessionId,
      startRestTimer,
      updateSession,
    ]
  );

  const handleCancelTimeSet = useCallback(() => {
    setActiveTimeSet(null);
  }, []);

  useEffect(() => {
    if (activeTimeSet && !activeTimeSet.isPreparing && activeTimeSet.remaining <= 0) {
      finalizeTimeSet(activeTimeSet);
    }
  }, [activeTimeSet, finalizeTimeSet]);

  const handleRemoveExercise = useCallback(
    (exerciseId: string) => {
      if (!sessionId) {
        return;
      }
      const currentSession = sessions.find((s) => s.id === sessionId);
      if (!currentSession) {
        return;
      }
      if (currentSession.status === 'completed') {
        Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
        return;
      }
      Alert.alert(
        '운동 삭제',
        '해당 운동을 세션에서 삭제할까요?',
        [
          { text: '취소', style: 'cancel' },
          {
            text: '삭제',
            style: 'destructive',
            onPress: () => {
              updateSession(sessionId, (session) => ({
                ...session,
                exerciseLogs: session.exerciseLogs.filter((exercise) => exercise.id !== exerciseId),
              }));
            },
          },
        ]
      );
    },
    [activeSession, sessionId, updateSession]
  );

  const editingSetKey = editingSet ? makeSetKey(editingSet.exerciseId, editingSet.setId) : null;
  const activeRestKey = restTimer.restTimer ? makeSetKey(restTimer.restTimer.exerciseId, restTimer.restTimer.setId) : null;

  const getNextSetTarget = useCallback(
    (exerciseId: string, setId: string): NextTarget => {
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

  const findFirstPendingSet = useCallback((): NextTarget => {
    if (!activeSession) {
      return null;
    }
    for (const exercise of activeSession.exerciseLogs) {
      const pending = exercise.setLogs.find((set) => set.status !== 'completed');
      if (pending) {
        return { exerciseId: exercise.id, setId: pending.id };
      }
    }
    return null;
  }, [activeSession]);

  const findNextPendingAfter = useCallback(
    (reference: NextTarget): NextTarget => {
      if (!reference || !activeSession) {
        return null;
      }
      let probe: NextTarget = reference;
      while (true) {
        const next = getNextSetTarget(probe.exerciseId, probe.setId);
        if (!next) {
          return null;
        }
        const exercise = activeSession.exerciseLogs.find((item) => item.id === next.exerciseId);
        const set = exercise?.setLogs.find((item) => item.id === next.setId);
        if (set && set.status !== 'completed') {
          return next;
        }
        probe = next;
      }
    },
    [activeSession, getNextSetTarget]
  );

  const handleResetSetProgress = useCallback(
    (exerciseId: string, setId: string) => {
      if (!sessionId) {
        return;
      }
      // 초기화 후 다음 진행 순서를 다시 계산하도록 참조를 비워둔다.
      lastSelectedSetRef.current = null;
      updateSession(sessionId, (session: WorkoutSessionLog) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exercise: WorkoutExerciseLog) => {
          if (exercise.id !== exerciseId) {
            return exercise;
          }
          return {
            ...exercise,
            setLogs: exercise.setLogs.map((set: WorkoutSetLog) =>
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

  const latestInProgressSession = useMemo(() => {
    if (!selectedProgram) {
      return null;
    }
    return (
      [...sessions]
        .filter((session: WorkoutSessionLog) => session.programId === selectedProgram.id && session.status === 'in-progress')
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0] ?? null
    );
  }, [selectedProgram, sessions]);

  const recommendedNextDayForProgram = useMemo(() => {
    if (!selectedProgram || !orderedSelectedProgramDays.length) {
      return null;
    }
    if (latestCompletedSession) {
      const nextId = resolveNextDayId(selectedProgram, latestCompletedSession.dayId);
      return orderedSelectedProgramDays.find((day) => day.id === nextId) ?? orderedSelectedProgramDays[0];
    }
    if (!selectedDay) {
      return orderedSelectedProgramDays[0];
    }
    const currentIndex = orderedSelectedProgramDays.findIndex((day) => day.id === selectedDay.id);
    if (currentIndex === -1) {
      return orderedSelectedProgramDays[0];
    }
    const nextIndex = (currentIndex + 1) % orderedSelectedProgramDays.length;
    return orderedSelectedProgramDays[nextIndex];
  }, [latestCompletedSession, orderedSelectedProgramDays, resolveNextDayId, selectedDay, selectedProgram]);

  const performStart = useCallback(
    (day: ProgramDay, dateKey: string, forceNew?: boolean, applyAutoProgression: boolean = true) => {
      if (!selectedProgram) {
        return;
      }
      setIsStarting(true);
      startSession({ program: selectedProgram, day, date: dateKey, forceNew, applyAutoProgression }).finally(() =>
        setIsStarting(false)
      );
    },
    [selectedProgram, startSession]
  );

  const triggerSessionStart = useCallback(
    (forceNew?: boolean) => {
      if (!selectedProgram || !selectedDay) {
        return;
      }
      if (requiresFiveThreeOneTrainingMax(selectedProgram)) {
        navigation.navigate('ProgramEditor', { programId: selectedProgram.id });
        return;
      }
      if (requiresStrongLiftsStartingWeights(selectedProgram)) {
        navigation.navigate('ProgramEditor', { programId: selectedProgram.id });
        return;
      }
      const executeStart = (dayOverride?: ProgramDay, dateOverride?: string, applyAutoProgression = true) => {
        performStart(dayOverride ?? selectedDay, dateOverride ?? selectedDate, forceNew, applyAutoProgression);
      };
      const hasFreshInProgress =
        latestInProgressSession &&
        (!latestCompletedSession || (latestCompletedSession.startedAt ?? 0) <= (latestInProgressSession.startedAt ?? 0));
      if (
        hasFreshInProgress &&
        latestInProgressSession &&
        (latestInProgressSession.dayId !== selectedDay.id || latestInProgressSession.date !== selectedDate)
      ) {
        const inProgressDay = selectedProgram.days.find((day) => day.id === latestInProgressSession.dayId);
        const inProgressDayLabel = inProgressDay?.title ?? '이전 분할';
        const inProgressDateLabel = formatDisplayDate(latestInProgressSession.date);
        setChoicePrompt({
          title: '이전 운동이 아직 끝나지 않았어요',
          message: `${inProgressDateLabel} · ${inProgressDayLabel} 운동이 미완료 상태예요.\n어떻게 진행할까요?`,
          options: [
            {
              label: '이전 운동 완료 처리하고 오늘 운동 시작',
              tone: 'primary',
              onPress: async () => {
                clearRestNotifications();
                try {
                  await completeSession(latestInProgressSession.id);
                } catch {
                  Alert.alert('운동 완료 실패', '기록을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
                  return;
                }
                executeStart(undefined, selectedDate, true);
              },
            },
            {
              label: '이전 운동 이어서 하기',
              onPress: () => {
                const continuedDay =
                  selectedProgram?.days.find((day) => day.id === latestInProgressSession.dayId) ?? null;
                if (!continuedDay || !selectedProgram) {
                  return;
                }
                abortSession(latestInProgressSession.id);
                setSelectedDayId(continuedDay.id);
                performStart(continuedDay, selectedDate, true);
              },
            },
            { label: '취소', tone: 'cancel' },
          ],
        });
        return;
      }
      if (selectedProgram?.settings?.autoProgressionEnabled === false) {
        executeStart(undefined, undefined, false);
        return;
      }
      // 사용자의 요청에 따라, 지난 세션 성공 시 자동으로 증량이 적용된 상태로 시작한다.
      executeStart(undefined, undefined, true);
    },
    [
      abortSession,
      completeSession,
      latestCompletedSameDay,
      latestInProgressSession,
      performStart,
      selectedDate,
      selectedDay,
      selectedProgram,
      setSelectedDayId,
    ]
  );

  useEffect(() => {
    if (!route.params?.autoStart) {
      return;
    }
    if (route.params?.dayId && route.params.dayId !== selectedDayId) {
      return;
    }
    if (route.params?.date && route.params.date !== selectedDate) {
      return;
    }
    if (selectedProgram && selectedDay && !isStarting) {
      triggerSessionStart();
      navigation.setParams({ ...route.params, autoStart: false });
    }
  }, [isStarting, navigation, route.params, selectedDate, selectedDay, selectedDayId, selectedProgram, triggerSessionStart]);

  const handlePressSet = useCallback(
    (exerciseId: string, setId: string) => {
      if (!sessionId) {
        return;
      }
      const currentSession = sessions.find((s) => s.id === sessionId);
      if (!currentSession) {
        return;
      }
      if (currentSession.status === 'completed') {
        Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
        return;
      }
      const exercise = currentSession.exerciseLogs.find((item) => item.id === exerciseId);
      const setLog = exercise?.setLogs.find((log) => log.id === setId);
      if (!exercise || !setLog) {
        return;
      }
      lastSelectedSetRef.current = { exerciseId, setId };

      if (exercise.metricType === 'time') {
        const targetSeconds = Math.max(1, setLog.targetReps ?? 0);
        const startTimer = () =>
          setActiveTimeSet({
            sessionId,
            exerciseId,
            setId,
            exerciseName: exercise.name,
            duration: targetSeconds,
            remaining: PREP_COUNTDOWN_SECONDS, // 5초 준비 시간
            phaseEndsAt: Date.now() + PREP_COUNTDOWN_SECONDS * 1000,
            isPreparing: true,
          });
        if (activeTimeSet && activeTimeSet.exerciseId === exerciseId && activeTimeSet.setId === setId) {
          setActiveTimeSet(null);
          return;
        }
        if (activeTimeSet && (activeTimeSet.exerciseId !== exerciseId || activeTimeSet.setId !== setId)) {
          Alert.alert('다른 타이머가 진행 중이에요', '현재 타이머를 중지하고 새로 시작할까요?', [
            { text: '유지', style: 'cancel' },
            { text: '새 타이머', style: 'destructive', onPress: () => startTimer() },
          ]);
          return;
        }
        // 시간 기록 시작 시 진행 중인 휴식 알림/메시지는 닫는다.
        if (restTimer.restTimer || restTimer.restCompleteMessage) {
          restTimer.skipRestTimer();
          restTimer.dismissRestMessage();
        }
        startTimer();
        return;
      }

      if (setLog.status === 'completed') {
        const nextReps = setLog.actualReps - 1;
        const restored = nextReps <= 0 ? setLog.targetReps : nextReps;
        updateSession(sessionId, (session: WorkoutSessionLog) => ({
          ...session,
          exerciseLogs: session.exerciseLogs.map((exerciseItem: WorkoutExerciseLog) => {
            if (exerciseItem.id !== exerciseId) {
              return exerciseItem;
            }
            return {
              ...exerciseItem,
              setLogs: exerciseItem.setLogs.map((setItem: WorkoutSetLog) =>
                setItem.id === setId ? { ...setItem, actualReps: Math.max(1, restored) } : setItem
              ),
            };
          }),
        }));
        return;
      }

      updateSession(sessionId, (session: WorkoutSessionLog) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exerciseItem: WorkoutExerciseLog) => {
          if (exerciseItem.id !== exerciseId) {
            return exerciseItem;
          }
          return {
            ...exerciseItem,
            setLogs: exerciseItem.setLogs.map((setItem: WorkoutSetLog) =>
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
      if (currentSession.status === 'in-progress') {
        const failedStrongLiftsSet =
          isStrongLiftsFiveByFiveProgram(selectedProgram ?? undefined) &&
          (setLog.status === 'failed' || setLog.actualReps < setLog.targetReps);
        startRestTimer(exercise, setId, failedStrongLiftsSet ? 300 : undefined);
      }
      const nextTarget = getNextSetTarget(exerciseId, setId);
      if (nextTarget) {
        scrollToSetKey(makeSetKey(nextTarget.exerciseId, nextTarget.setId));
      }
    },
    [activeSession, activeTimeSet, getNextSetTarget, scrollToSetKey, selectedProgram, sessionId, startRestTimer, updateSession, sessions]
  );

  const handleCompleteNextPendingSet = useCallback(() => {
    if (!activeSession) {
      return;
    }

    // If warmup should be shown, start warmup first before completing any set
    if (showWarmupPrompt) {
      handleStartWarmupRest();
      return;
    }

    const candidate = findNextPendingAfter(lastSelectedSetRef.current) ?? findFirstPendingSet();
    if (!candidate) {
      Alert.alert('모든 세트를 완료했어요', '남아있는 세트가 없습니다.');
      return;
    }
    handlePressSet(candidate.exerciseId, candidate.setId);
  }, [activeSession, findFirstPendingSet, findNextPendingAfter, handlePressSet, showWarmupPrompt, handleStartWarmupRest]);

  const nextPendingTarget = useMemo(() => {
    if (!activeSession) {
      return null;
    }
    return findNextPendingAfter(lastSelectedSetRef.current) ?? findFirstPendingSet();
  }, [activeSession, findFirstPendingSet, findNextPendingAfter]);

  const nextPendingLabel = useMemo(() => {
    if (!activeSession || !nextPendingTarget) {
      return '';
    }
    const exercise = activeSession.exerciseLogs.find((item) => item.id === nextPendingTarget.exerciseId);
    const setLog = exercise?.setLogs.find((item) => item.id === nextPendingTarget.setId);
    if (!exercise || !setLog) {
      return '';
    }
    const metricType = exercise.metricType ?? 'weight';
    const reps = Number.isFinite(setLog.targetReps) ? setLog.targetReps : 0;
    const targetWeight = Number.isFinite(setLog.targetWeightKg) ? setLog.targetWeightKg : 0;
    const actualWeight = Number.isFinite(setLog.actualWeightKg) ? setLog.actualWeightKg : 0;
    const resolvedWeight = actualWeight > 0 ? actualWeight : targetWeight;
    const hasWeight = resolvedWeight > 0;
    const repLabel = `${Math.max(0, reps)}회`;
    const weightLabel = hasWeight ? `${resolvedWeight.toFixed(1)}kg` : '';
    const metricLabel =
      metricType === 'time'
        ? formatCountdown(Math.max(0, reps))
        : hasWeight
          ? `${weightLabel} x ${Math.max(0, reps)}`
          : repLabel;
    return `${exercise.name} ${setLog.setNumber}세트 · ${metricLabel}`;
  }, [activeSession, nextPendingTarget]);

  const pipScrollTargetRef = useRef<NextTarget>(null);
  const pipNextSetThrottleRef = useRef(0);
  const pipAlarmThrottleRef = useRef(0);

  const pipRemainingSeconds = useMemo(() => {
    if (activeTimeSet?.remaining != null) {
      return Math.max(0, activeTimeSet.remaining);
    }
    if (restTimer.restTimer?.secondsRemaining != null) {
      return Math.max(0, restTimer.restTimer.secondsRemaining);
    }
    return null;
  }, [activeTimeSet?.remaining, restTimer.restTimer?.secondsRemaining]);

  // PiP 네이티브 알람 재무장을 위한 인스턴스 식별자. remaining 값의 대소 비교로 "새 타이머
  // 시작"을 추론하면, 백그라운드에서 밀린 세트 완료를 짧은 간격으로 연달아 반영할 때
  // remaining이 같은 값 근처를 오가며 알람이 반복 발화할 수 있다. 휴식/타임세트 인스턴스마다
  // 고유한 토큰(만료 시각 포함)을 네이티브로 보내, 토큰이 실제로 바뀔 때만 재무장하게 한다.
  const pipTimerToken = useMemo(() => {
    if (activeTimeSet) {
      return `time:${activeTimeSet.exerciseId}:${activeTimeSet.setId}:${activeTimeSet.phaseEndsAt}`;
    }
    if (restTimer.restTimer) {
      return `rest:${restTimer.restTimer.exerciseId}:${restTimer.restTimer.setId}:${restTimer.restTimer.expiresAt}`;
    }
    return null;
  }, [activeTimeSet, restTimer.restTimer]);

  const isDrainingNextSetRef = useRef(false);

  // PiP 탭이 백그라운드에서 JS 브릿지가 멈춰 유실되는 것에 대한 안전망.
  // 네이티브가 탭 횟수를 누적해두면(PipOverlayController.pendingNextSetTaps), 여기서 그만큼
  // 순차적으로 세트 완료를 따라잡는다. 라이브 이벤트와 포그라운드 복귀 시 양쪽에서 호출된다.
  const drainQueuedNextSetTaps = useCallback(() => {
    if (Platform.OS !== 'android' || isDrainingNextSetRef.current) {
      return;
    }
    let count = 0;
    try {
      count = PipAndroid.consumeQueuedNextSetTaps?.() ?? 0;
    } catch {
      count = 0;
    }
    if (count <= 0) {
      return;
    }
    isDrainingNextSetRef.current = true;
    let remaining = count;
    const step = () => {
      remaining -= 1;
      if (nextPendingTarget) {
        pipScrollTargetRef.current = nextPendingTarget;
      }
      handleCompleteNextPendingSet();
      if (remaining > 0) {
        setTimeout(step, 80);
      } else {
        isDrainingNextSetRef.current = false;
      }
    };
    step();
  }, [handleCompleteNextPendingSet, nextPendingTarget]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const subscription = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState !== 'active') {
        return;
      }
      drainQueuedNextSetTaps();
      const target = pipScrollTargetRef.current;
      if (!target) {
        return;
      }
      pipScrollTargetRef.current = null;
      const targetKey = makeSetKey(target.exerciseId, target.setId);
      setTimeout(() => scrollToSetKey(targetKey), 150);
    });

    return () => subscription.remove();
  }, [drainQueuedNextSetTaps, scrollToSetKey]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const inProgress = sessionForSelectedDate?.status === 'in-progress';
    PipAndroid.setSessionActive(inProgress);

    if (!inProgress || !activeSession) {
      return;
    }

    PipAndroid.updatePipState(nextPendingLabel, pipRemainingSeconds, Boolean(nextPendingTarget), pipTimerToken);
    PipAndroid.setPipActionsEnabled(Boolean(nextPendingTarget));
  }, [activeSession, nextPendingLabel, nextPendingTarget, pipRemainingSeconds, pipTimerToken, sessionForSelectedDate?.status]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }
    PipAndroid.setAlarmSettings(alarmSoundEnabled, restVibrationDuration, alarmVolume);
  }, [alarmSoundEnabled, alarmVolume, restVibrationDuration]);

  useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const subscription = PipAndroid.addListener('onPipAction', (event: { action?: string } | undefined) => {
      if (event?.action === 'next-set') {
        // PiP 리모컨 버튼 연속 탭으로 인한 중복 완료를 방지한다.
        const now = Date.now();
        if (now - pipNextSetThrottleRef.current < 1000) {
          return;
        }
        pipNextSetThrottleRef.current = now;
        drainQueuedNextSetTaps();
      }
      if (event?.action === 'alarm-finished') {
        const now = Date.now();
        if (now - pipAlarmThrottleRef.current < 1500) {
          return;
        }
        pipAlarmThrottleRef.current = now;
        lastPipAlarmAtRef.current = now;
      }
    });

    return () => subscription?.remove?.();
  }, [drainQueuedNextSetTaps]);

  const openCompletionIntensityModal = useCallback(() => {
    setCompletionIntensityModalVisible(true);
  }, []);

  const handleLongPressSet = useCallback((exerciseId: string, setId: string) => {
    const currentSession = sessions.find((s) => s.id === sessionId);
    if (currentSession?.status === 'completed') {
      Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
      return;
    }
    setEditingSet((prev) => {
      if (prev && prev.exerciseId === exerciseId && prev.setId === setId) {
        return null;
      }
      return { exerciseId, setId };
    });
  }, [sessions, sessionId]);

  const handleModalCommitMetric = useCallback(
    (field: 'actualWeightKg' | 'actualReps', value: number) => {
      if (!editingSet || !sessionId) {
        return;
      }
      const currentSession = sessions.find((s) => s.id === sessionId);
      if (currentSession?.status === 'completed') {
        Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
        return;
      }
      updateSession(sessionId, (session) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exercise) => {
          if (exercise.id !== editingSet.exerciseId) {
            return exercise;
          }
          return {
            ...exercise,
            setLogs: exercise.setLogs.map((set) => {
              if (set.id !== editingSet.setId) {
                return set;
              }
              const isCompletedSet = set.status === 'completed';
              if (field === 'actualWeightKg') {
                return isCompletedSet
                  ? { ...set, actualWeightKg: value }
                  : { ...set, actualWeightKg: value, targetWeightKg: value };
              }
              return isCompletedSet
                ? { ...set, actualReps: value }
                : { ...set, actualReps: value, targetReps: value };
            }),
          };
        }),
      }));
    },
    [editingSet, sessionId, sessions, updateSession]
  );

  const handleApplyProgression = useCallback(
    (exerciseId: string) => {
      if (!sessionId) {
        return;
      }
      const currentSession = sessions.find((s) => s.id === sessionId);
      if (!currentSession) return;

      if (currentSession.status === 'completed') {
        Alert.alert('완료된 세션이에요', '기록을 수정하려면 하단의 완료 취소를 먼저 눌러주세요.');
        return;
      }

      const programDay = selectedProgram?.days.find((day) => day.id === currentSession.dayId);
      const protocolPlan = selectedProgram && programDay
        ? buildFiveThreeOneSessionPlan({ program: selectedProgram, day: programDay, sessions })
        : null;
      const selectedExercise = currentSession.exerciseLogs.find((exercise) => exercise.id === exerciseId);
      const isFiveThreeOneAssistance = Boolean(
        currentSession.protocolSession?.kind === 'five-three-one' &&
          selectedProgram &&
          selectedExercise &&
          protocolPlan &&
          !isFiveThreeOneProtocolManagedExercise(protocolPlan, selectedExercise.programExerciseId)
      );

      if (isFiveThreeOneAssistance && selectedProgram && selectedExercise && protocolPlan) {
        const currentMode = selectedExercise.progression?.assistanceMode ?? getFiveThreeOneAssistanceProgressionMode(
          selectedProgram,
          selectedExercise.programExerciseId
        );
        const nextMode = currentMode === 'tm' ? 'hold' : 'tm';
        const lastSuccessfulExercise = sessions
          .filter(
            (session) =>
              session.id !== currentSession.id &&
              session.programId === currentSession.programId &&
              session.dayId === currentSession.dayId &&
              session.status === 'completed' &&
              (session.startedAt ?? 0) < (currentSession.startedAt ?? 0)
          )
          .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0]
          ?.exerciseLogs.find((exercise) => exercise.programExerciseId === selectedExercise.programExerciseId);
        const incrementKg = selectedExercise.weightIncrementKg ?? 0;
        const nextWeights = nextMode === 'tm'
          ? lastSuccessfulExercise
            ? lastSuccessfulExercise.setLogs.map((set) => Math.round((set.actualWeightKg + incrementKg) * 10) / 10)
            : protocolPlan.assistancePrescriptions[selectedExercise.programExerciseId]?.weightKg == null
              ? null
              : selectedExercise.setLogs.map(() => protocolPlan.assistancePrescriptions[selectedExercise.programExerciseId].weightKg)
          : lastSuccessfulExercise?.setLogs.map((set) => set.actualWeightKg) ?? null;

        updateProgram(selectedProgram.id, (program) =>
          setFiveThreeOneAssistanceProgressionMode(program, selectedExercise.programExerciseId, nextMode)
        );
        updateSession(sessionId, (session) => ({
          ...session,
          exerciseLogs: session.exerciseLogs.map((exercise) => {
            if (exercise.id !== exerciseId) return exercise;
            return {
              ...exercise,
              setLogs: nextWeights
                ? exercise.setLogs.map((set, index) =>
                    set.status === 'completed'
                      ? set
                      : { ...set, targetWeightKg: nextWeights[index] ?? nextWeights[0], actualWeightKg: nextWeights[index] ?? nextWeights[0] }
                  )
                : exercise.setLogs,
              progression: { ...exercise.progression, assistanceMode: nextMode },
            };
          }),
        }));
        return;
      }

      updateSession(sessionId, (session) => ({
        ...session,
        exerciseLogs: session.exerciseLogs.map((exercise) => {
          if (exercise.id !== exerciseId) return exercise;
          const progression = exercise.progression ?? {
            weightDelta: exercise.weightIncrementKg ?? 0,
            repsDelta: exercise.repsIncrement ?? 0,
            timeDelta: exercise.timeIncrementSeconds ?? 0,
            applied: false,
          };
          const weightDelta = (progression.weightDelta ?? 0) || (exercise.weightIncrementKg ?? 0);
          const repsDelta = (progression.repsDelta ?? 0) || (exercise.repsIncrement ?? 0);
          const timeDelta = (progression.timeDelta ?? 0) || (exercise.timeIncrementSeconds ?? 0);
          const metricType = exercise.metricType ?? 'weight';
          const setLogs = exercise.setLogs.map((set) => {
            if (!progression.applied) {
              if (set.status === 'completed') {
                return set;
              }
              if (metricType === 'weight' && weightDelta > 0) {
                return {
                  ...set,
                  targetWeightKg: Math.max(0, Math.round((set.targetWeightKg + weightDelta) * 10) / 10),
                  actualWeightKg: Math.max(0, Math.round((set.actualWeightKg + weightDelta) * 10) / 10),
                };
              }
              if (metricType === 'reps' && repsDelta > 0) {
                return {
                  ...set,
                  targetReps: Math.max(0, set.targetReps + repsDelta),
                  actualReps: Math.max(0, set.actualReps + repsDelta),
                };
              }
              if (metricType === 'time' && timeDelta > 0) {
                return {
                  ...set,
                  targetReps: Math.max(0, set.targetReps + timeDelta),
                  actualReps: Math.max(0, set.actualReps + timeDelta),
                };
              }
              return set;
            }
            // Revert applied progression
            if (metricType === 'weight' && weightDelta > 0) {
              return {
                ...set,
                targetWeightKg: Math.max(0, Math.round((set.targetWeightKg - weightDelta) * 10) / 10),
                actualWeightKg:
                  set.status === 'completed'
                    ? set.actualWeightKg
                    : Math.max(0, Math.round((set.actualWeightKg - weightDelta) * 10) / 10),
              };
            }
            if (metricType === 'reps' && repsDelta > 0) {
              return {
                ...set,
                targetReps: Math.max(0, set.targetReps - repsDelta),
                actualReps:
                  set.status === 'completed'
                    ? set.actualReps
                    : Math.max(0, set.actualReps - repsDelta),
              };
            }
            if (metricType === 'time' && timeDelta > 0) {
              return {
                ...set,
                targetReps: Math.max(0, set.targetReps - timeDelta),
                actualReps:
                  set.status === 'completed'
                    ? set.actualReps
                    : Math.max(0, set.actualReps - timeDelta),
              };
            }
            return set;
          });
          return {
            ...exercise,
            setLogs,
            progression: { ...progression, applied: !progression.applied },
          };
        }),
      }));
    },
    [selectedProgram, sessionId, sessions, updateProgram, updateSession]
  );

  const handleDismissEditingSet = useCallback(() => {
    if (editingSet) {
      setEditingSet(null);
    }
  }, [editingSet]);

  useEffect(() => {
    if (!editingSet || !activeSession) {
      return;
    }
    const exists = activeSession.exerciseLogs.some(
      (exercise) => exercise.id === editingSet.exerciseId && exercise.setLogs.some((set) => set.id === editingSet.setId)
    );
    if (!exists) {
      setEditingSet(null);
    }
  }, [activeSession, editingSet]);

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

  const handleModalResetProgress = useCallback(() => {
    if (!editingSet) {
      return;
    }
    handleResetSetProgress(editingSet.exerciseId, editingSet.setId);
    handleDismissEditingSet();
  }, [editingSet, handleDismissEditingSet, handleResetSetProgress]);

  const handleUpdateNotes = useCallback(
    (value: string) => {
      if (!sessionId) {
        return;
      }
      updateSession(sessionId, (session: WorkoutSessionLog) => ({
        ...session,
        notes: value,
      }));
    },
    [sessionId, updateSession]
  );

  const applyIntensitySelection = useCallback(
    async (value: PerceivedIntensity) => {
      if (!sessionId || !activeSession || activeSession.status === 'aborted') {
        return false;
      }
      setSelectedIntensity(value);
      await updateSession(sessionId, (session: WorkoutSessionLog) => ({
        ...session,
        perceivedIntensity: value,
      }));
      return true;
    },
    [activeSession, sessionId, updateSession]
  );

  useEffect(() => {
    isCompletingSessionRef.current = isCompletingSession;
  }, [isCompletingSession]);

  const performCompletion = useCallback(async (timestamp?: number) => {
    if (!sessionId) return;
    if (isCompletingSessionRef.current) {
      return;
    }
    isCompletingSessionRef.current = true;
    setIsCompletingSession(true);
    try {
      if (!isActivePremium) {
        const result = await showRewarded({ timeoutMs: 15000, settleTimeoutMs: 18000 });
        const isAdLoadFailure =
          !result.shown &&
          (result.reason === 'not_loaded' || result.reason === 'error' || result.reason === 'unsupported');
        if (isAdLoadFailure) {
          console.warn('[Ads] Rewarded unavailable, proceeding completion without ad', result);
        } else if (!(result.shown && result.earned)) {
          console.warn('[Ads] Workout completion rewarded not earned', result);
          if (result.shown && !result.earned) {
            Alert.alert(
              '운동 완료 취소됨',
              '광고를 끝까지 시청하지 않아 운동 완료 처리되지 않았습니다.'
            );
          } else {
            Alert.alert('광고 시청 필요', '광고를 끝까지 시청해야 운동 완료 처리됩니다.');
          }
          return;
        }
      }
      clearRestNotifications();
      await completeSession(sessionId, timestamp);
    } finally {
      isCompletingSessionRef.current = false;
      setIsCompletingSession(false);
    }
  }, [clearRestNotifications, completeSession, isActivePremium, sessionId, showRewarded]);

  const handleComplete = useCallback(async (options?: { skipTimePrompt?: boolean; skipFailurePrompt?: boolean }) => {
    if (!sessionId) return;
    if (isCompletingSessionRef.current) return;
    const failure =
      !options?.skipFailurePrompt && activeSession && selectedProgram
        ? getFiveThreeOneMainLiftFailure({ program: selectedProgram, session: activeSession })
        : null;
    if (failure && activeSession && selectedProgram) {
      const completeWithFailureDecision = async (decision: 'retry' | 'reduce-tm' | 'continue') => {
        if (decision !== 'continue') {
          await updateSession(sessionId, (session) => ({
            ...session,
            protocolSession:
              session.protocolSession?.kind === 'five-three-one'
                ? { ...session.protocolSession, minimumRepFailure: true }
                : session.protocolSession,
          }));
        }
        if (decision === 'reduce-tm') {
          updateProgram(selectedProgram.id, (program) => {
            if (program.protocol?.kind !== 'five-three-one') {
              return program;
            }
            return {
              ...program,
              protocol: {
                ...program.protocol,
                trainingMaxKg: reduceFiveThreeOneTrainingMax(program.protocol.trainingMaxKg, failure.lift),
              },
            };
          });
        }
        await handleComplete({ skipFailurePrompt: true });
      };

      setChoicePrompt({
        title: '최소 반복 실패',
        message: `${failure.label} 메인 세트의 최소 반복을 채우지 못했어요. 실패까지 더 밀지 말고 보충 세트는 줄이거나 생략하세요. 다음 진행을 선택하세요.`,
        options: [
          {
            label: '같은 주차·같은 리프트 재시도',
            tone: 'primary',
            onPress: () => {
              void completeWithFailureDecision('retry');
            },
          },
          {
            label: 'TM 낮추고 재시도',
            onPress: () => {
              void completeWithFailureDecision('reduce-tm');
            },
          },
          {
            label: '이번만 다음 주차로 진행',
            onPress: () => {
              void completeWithFailureDecision('continue');
            },
          },
          { label: '취소', tone: 'cancel' },
        ],
      });
      return;
    }
    if (options?.skipTimePrompt) {
      performCompletion();
      return;
    }
    Alert.alert('세션 완료', '완료 시간을 설정할까요?', [
      { text: '취소', style: 'cancel' },
      {
        text: '완료 시간 직접 입력',
        onPress: () => {
          const now = new Date();
          const hh = String(now.getHours()).padStart(2, '0');
          const mm = String(now.getMinutes()).padStart(2, '0');
          setManualFinishTime(`${hh}:${mm}`);
          setCompleteWithTimeModalVisible(true);
        },
      },
      { text: '지금 완료', style: 'default', onPress: () => performCompletion() },
    ]);
  }, [activeSession, performCompletion, selectedProgram, sessionId, updateProgram, updateSession]);

  const handleConfirmManualCompletion = useCallback(() => {
    if (!activeSession) return;
    const parts = manualFinishTime.split(':');
    if (parts.length !== 2) {
      Alert.alert('시간 형식 오류', 'HH:MM 형식으로 입력해주세요.');
      return;
    }
    const hh = Number(parts[0]);
    const mm = Number(parts[1]);
    if (isNaN(hh) || isNaN(mm) || hh < 0 || hh > 23 || mm < 0 || mm > 59) {
      Alert.alert('시간 형식 오류', '올바른 시간을 입력해주세요.');
      return;
    }

    // Use startedAt as the base date, fallback to now if not available
    const baseDate = new Date(activeSession.startedAt ?? Date.now());
    const targetDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), hh, mm);

    // If the target time is earlier than the start time, assume it crossed midnight
    if (activeSession.startedAt && targetDate.getTime() < activeSession.startedAt) {
      targetDate.setDate(targetDate.getDate() + 1);
    }

    performCompletion(targetDate.getTime());
    setCompleteWithTimeModalVisible(false);
  }, [activeSession, manualFinishTime, performCompletion]);

  const handleSelectCompletionIntensity = useCallback(
    async (value: PerceivedIntensity) => {
      setCompletionIntensityModalVisible(false);
      const applied = await applyIntensitySelection(value);
      if (!applied) {
        return;
      }
      completionPromptShownRef.current = true;
      lastCompletionPromptTimeRef.current = Date.now();
      await handleComplete({ skipTimePrompt: true });
    },
    [applyIntensitySelection, handleComplete]
  );

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'in-progress' || hasPendingSets) {
      setCompletionIntensityModalVisible(false);
    }
  }, [activeSession, hasPendingSets]);

  useEffect(() => {
    if (!activeSession || activeSession.status !== 'in-progress') {
      completionPromptShownRef.current = false;
      return;
    }
    if (isCompletingSession) {
      return;
    }
    if (!hasPendingSets && !completionPromptShownRef.current) {
      const now = Date.now();
      // 중복 팝업 방지 (최근 3초 이내에 팝업이 뜬 적이 없어야 함)
      if (now - lastCompletionPromptTimeRef.current > 3000) {
        completionPromptShownRef.current = true;
        lastCompletionPromptTimeRef.current = now;
        if (selectedIntensity) {
          handleComplete();
        } else {
          openCompletionIntensityModal();
        }
      }
    }
    if (hasPendingSets) {
      completionPromptShownRef.current = false;
    }
  }, [activeSession, hasPendingSets, handleComplete, isCompletingSession, openCompletionIntensityModal, selectedIntensity]);

  const handleUndoCompletion = useCallback(() => {
    if (!sessionId || !activeSession || activeSession.status !== 'completed') {
      return;
    }
    Alert.alert('완료를 취소할까요?', '세션을 다시 진행 중 상태로 되돌립니다. (클라우드 상태도 변경됩니다)', [
      { text: '유지', style: 'cancel' },
      {
        text: '취소하고 계속하기',
        style: 'destructive',
        onPress: () => {
          completionPromptShownRef.current = true;
          resumeSession(sessionId);
        },
      },
    ]);
  }, [activeSession, sessionId, resumeSession]);

  const handleResetSession = useCallback(() => {
    if (!activeSession || !selectedDay || !selectedProgram) {
      return;
    }
    Alert.alert(
      '세트 다시 불러오기',
      '프로그램 변경 사항을 반영하려면 현재 세션 기록이 초기화됩니다. 계속할까요?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '재생성',
          style: 'destructive',
          onPress: () => {
            deleteSessionById(activeSession.id);
            triggerSessionStart(true);
          },
        },
      ]
    );
  }, [activeSession, deleteSessionById, selectedDay, selectedProgram, triggerSessionStart]);

  // useEffect(() => {
  //   if (!activeSession || !selectedDay || activeSession.status !== 'in-progress') {
  //     mismatchPromptShownRef.current = false;
  //     return;
  //   }
  //   if (sessionMatchesProgram) {
  //     mismatchPromptShownRef.current = false;
  //     return;
  //   }
  //   if (mismatchPromptShownRef.current) {
  //     return;
  //   }
  //   mismatchPromptShownRef.current = true;
  //   Alert.alert('프로그램이 수정되었어요', '세트 구성이 변경되었습니다. 최신 구성으로 다시 불러올까요?', [
  //     { text: '나중에', style: 'cancel' },
  //     { text: '세트 다시 불러오기', style: 'destructive', onPress: () => handleResetSession() },
  //   ]);
  // }, [activeSession, handleResetSession, selectedDay, sessionMatchesProgram]);

  const handleSelectIntensity = useCallback(
    (value: PerceivedIntensity) => {
      if (!sessionId || !activeSession || activeSession.status === 'aborted') {
        return;
      }
      void applyIntensitySelection(value);
      if (isCompletingSessionRef.current) {
        return;
      }
      // 세션이 진행 중인 경우 강도 선택 시 완료 여부 확인 (중복 방지 로직 포함)
      // activeSession.endedAt 체크 추가로 이미 완료된 세션에서 중복 팝업 방지
      if (activeSession.status === 'in-progress' && !activeSession.endedAt) {
        const now = Date.now();
        // 완료 취소 직후나 자동 팝업 직후의 중복 호출 방지 (2.5초 데드존)
        // 단, completionPromptShownRef가 true여도 수동 인터랙션(강도 선택)인 경우 쿨타임이 지났으면 보여줌
        if (now - lastCompletionPromptTimeRef.current > 2500) {
          lastCompletionPromptTimeRef.current = now;
          completionPromptShownRef.current = true; // 이후 자동 팝업 억제
          const message = hasPendingSets
            ? '남아있는 세트가 있어요. 그래도 지금 운동을 완료할까요?'
            : '선택한 강도로 오늘 운동을 마무리할까요?';
          Alert.alert('운동을 마무리할까요?', message, [
            { text: '계속 운동', style: 'cancel' },
            {
              text: '세션 완료',
              onPress: () => handleComplete({ skipTimePrompt: true }),
            },
          ]);
        }
      }
    },
    [activeSession, applyIntensitySelection, handleComplete, hasPendingSets, sessionId]
  );

  useEffect(() => {
    if (!selectedProgram || !pendingPastSession) {
      pendingPromptShownRef.current = null;
      return;
    }
    if (pendingPastSession.programId !== selectedProgram.id) {
      return;
    }
    if (todayInProgressSession || todayCompletedSession) {
      return;
    }
    // Don't show popup if there's a completed session after the pending one
    if (latestCompletedSession && latestCompletedSession.date > pendingPastSession.date) {
      return;
    }
    if (pendingPromptShownRef.current === pendingPastSession.id) {
      return;
    }
    pendingPromptShownRef.current = pendingPastSession.id;
    const pendingDay = selectedProgram.days.find((day) => day.id === pendingPastSession.dayId);
    const pendingDayLabel = pendingDay?.title ?? '이전 분할';
    const pendingDateLabel = formatDisplayDate(pendingPastSession.date);
    setChoicePrompt({
      title: '이전 운동이 아직 끝나지 않았어요',
      message: `${pendingDateLabel} · ${pendingDayLabel} 운동이 미완료 상태예요.\n어떻게 진행할까요?`,
      options: [
        {
          label: '이전 운동 완료 처리하고 다음 분할로 이동',
          tone: 'primary',
          onPress: async () => {
            clearRestNotifications();
            try {
              await completeSession(pendingPastSession.id);
            } catch {
              Alert.alert('운동 완료 실패', '기록을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
              return;
            }
            const nextTarget = resolveNextDayId(selectedProgram, pendingPastSession.dayId) ?? pendingPastSession.dayId;
            setSelectedDayId(nextTarget);
            setSelectedDate(todayKey);
          },
        },
        {
          label: '이전 운동 이어서 하기',
          onPress: () => {
            setSelectedDayId(pendingPastSession.dayId);
            setSelectedDate(pendingPastSession.date);
          },
        },
        { label: '나중에', tone: 'cancel' },
      ],
    });
  }, [clearRestNotifications, completeSession, latestCompletedSession, pendingPastSession, resolveNextDayId, selectedProgram, setSelectedDate, setSelectedDayId, todayCompletedSession, todayInProgressSession, todayKey]);

  const handleSelectProgramFromPicker = useCallback(
    (programId: string) => {
      setSelectedProgramId(programId);
      const program = programs.find((item) => item.id === programId);
      if (program) {
        const ordered = [...program.days].sort((a, b) => a.order - b.order);
        const fallbackDayId = ordered[0]?.id ?? null;
        if (fallbackDayId) {
          setSelectedDayId(fallbackDayId);
        }
      } else {
        setSelectedDayId(null);
      }
    },
    [programs, setSelectedDayId, setSelectedProgramId]
  );

  const dayChangeLocked =
    sessionForSelectedDate != null && sessionForSelectedDate.status === 'completed';

  const handleSelectDayFromPicker = useCallback(
    (dayId: string) => {
      if (dayChangeLocked) {
        Alert.alert('이미 완료된 세션', '완료된 날짜에서는 분할을 바꿀 수 없어요. 다른 날짜를 선택해 주세요.');
        return;
      }
      if (sessionForSelectedDate && sessionForSelectedDate.dayId !== dayId) {
        deleteSessionById(sessionForSelectedDate.id);
      }
      setSelectedDayId(dayId);
      setProgramPickerVisible(false);
      setDayPickerVisible(false);
    },
    [dayChangeLocked, deleteSessionById, sessionForSelectedDate, setSelectedDayId]
  );

  const scrollContentStyle = useMemo(() => [styles.container], []);

  const intensityHelperText = activeSession
    ? activeSession.status === 'completed'
      ? '완료된 세션도 언제든 강도를 수정할 수 있어요.'
      : !hasPendingSets && !selectedIntensity
        ? '마지막 세트를 마쳤어요. 강도를 선택하면 오늘 운동을 마무리할 수 있어요.'
        : '선택 후 ‘세션 완료’를 누르면 오늘 운동이 마무리돼요.'
    : '세션을 시작하면 강도를 기록할 수 있어요.';

  const content = (
    <SafeAreaView edges={['left', 'right']} style={styles.safeArea}>
      <View style={styles.content}>
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={scrollContentStyle}
          contentInsetAdjustmentBehavior="never"
        >
          <View style={styles.dateStandalone}>
            <DateSelector date={selectedDate} onChange={setSelectedDate} />
          </View>

          {sessionQuickStats && activeSession ? (
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 2,
                marginBottom: 2,
              }}
            >
              <Text style={{ color: '#9CA3AF', fontSize: 11, flexShrink: 1 }} numberOfLines={1}>
                시작 <Text style={{ color: '#E5E7EB', fontWeight: '700' }}>{sessionQuickStats.start}</Text>
                {' · '}수행 <Text style={{ color: '#E5E7EB', fontWeight: '700' }}>{sessionQuickStats.duration}</Text>
                {' · '}볼륨 <Text style={{ color: '#E5E7EB', fontWeight: '700' }}>{sessionQuickStats.volume}</Text>
                {' · '}세트 <Text style={{ color: '#E5E7EB', fontWeight: '700' }}>{sessionQuickStats.sets}</Text>
              </Text>
              {/* 진행 중인 운동은 아직 '수행한 기록'이 아니라 종료 시각이 없어, 날짜를 옮기면
                  수행 시간이 현재 시각 기준으로 부풀어 오른다. 기록이 끝난 세션에서만 옮긴다. */}
              {activeSession.status !== 'in-progress' ? (
                <Pressable style={{ paddingLeft: 8, paddingVertical: 2 }} onPress={() => setDateChangeSession(activeSession)}>
                  <Text style={{ color: '#60A5FA', fontSize: 11, fontWeight: '700' }}>날짜 변경</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {selectedDay ? (
            <Pressable
              ref={dayInfoLeftRef}
              style={styles.dayChangeInline}
              onPress={() => {
                if (dayChangeLocked) {
                  Alert.alert('이미 완료된 세션', '완료된 날짜에서는 분할을 바꿀 수 없어요. 다른 날짜를 선택해 주세요.');
                  return;
                }
                if (orderedSelectedProgramDays.length > 0) {
                  setDayPickerVisible(true);
                }
              }}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.dayChangeInlineText} numberOfLines={1}>
                  {`DAY ${selectedDay.order + 1} · ${selectedDay.title}`}
                </Text>
                {fiveThreeOneSessionStatus ? (
                  <Text style={{ color: '#93C5FD', fontSize: 11, fontWeight: '800' }}>
                    {fiveThreeOneSessionStatus}
                  </Text>
                ) : null}
              </View>
              <Text style={styles.dayChangeInlineAction}>분할 변경 &gt;</Text>
            </Pressable>
          ) : null}

          {activeSession ? null : (
            <View style={styles.section}>
              <View style={styles.sessionPlaceholder}>
                <Text style={styles.sessionPlaceholderText}>아직 세션이 없습니다.</Text>
                <Text style={styles.sessionPlaceholderMeta}>
                  {selectedDay
                    ? `${formatDisplayDate(selectedDate)} · Day ${selectedDay.order + 1} · ${selectedDay.title}`
                    : '오늘 진행할 분할을 선택해주세요.'}
                </Text>
                <Pressable
                  style={styles.primaryButton}
                  ref={startSessionButtonRef}
                  onPress={() => triggerSessionStart()}
                  disabled={isStarting || !selectedDay}
                >
                  {isStarting ? <ActivityIndicator color="#050607" /> : <Text style={styles.primaryButtonText}>세션 시작</Text>}
                </Pressable>
              </View>
            </View>
          )}

          {activeSession ? (
            <>
              <View style={styles.section}>
                <View style={styles.sectionLabelRow}>
                  <Text style={styles.sectionLabel}>운동 기록</Text>
                  <Pressable onPress={handleCoachReplay}>
                    <Text style={styles.sectionLabelLink}>튜토리얼 다시 보기</Text>
                  </Pressable>
                </View>
                {activeSession.exerciseLogs.map((exercise, index) => (
                  <View key={exercise.id} collapsable={false} style={workoutCardMargins}>
                    <ExerciseLogCard
                      exercise={exercise}
                      layout={setCircleLayout}
                      onPressSet={handlePressSet}
                      onLongPressSet={handleLongPressSet}
                      onPressWeight={handleLongPressSet}
                      onApplyProgression={handleApplyProgression}
                      registerSetRef={registerSetRef}
                      editingSetKey={editingSetKey}
                      activeSetKey={activeRestKey}
                      activeTimeSet={activeTimeSet}
                      alignment={oneHandEnabled ? (preferLeftHand ? 'left' : 'right') : 'center'}
                      showHint={index === 0}
                      previousRecords={findPreviousExerciseRecords(
                        previousSessionForDay,
                        exercise.programExerciseId
                      )}
                      onShowPreviousRecords={setPreviousRecordsFocusId}
                      onRemoveExercise={
                        activeSession.status === 'in-progress' ? handleRemoveExercise : undefined
                      }
                      barbellWeight={selectedProgram?.settings?.equipment?.barbellWeight}
                      availablePlates={selectedProgram?.settings?.equipment?.availablePlates}
                      firstSetButtonRef={index === 0 ? firstSetCircleButtonRef : undefined}
                      firstSetWeightRef={index === 0 ? firstSetWeightButtonRef : undefined}
                    />
                  </View>
                ))}
                {activeSession.status === 'in-progress' ? (
                  <Pressable style={styles.addExerciseButton} onPress={handleOpenAddExerciseModal} ref={addExerciseButtonRef}>
                    <Text style={styles.addExerciseButtonText}>+ 자유 운동 추가</Text>
                    <Text style={styles.addExerciseButtonHelper}>필요한 세트를 직접 입력하고 이어서 진행하세요.</Text>
                  </Pressable>
                ) : null}
              </View>
              {activeSession.status !== 'aborted' ? (
                <View ref={intensitySelectorRef} collapsable={false}>
                  <IntensitySelector
                    selected={selectedIntensity}
                    onSelect={handleSelectIntensity}
                    helper={intensityHelperText}
                    disabled={isCompletingSession || activeSession.status !== 'in-progress'}
                  />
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
              {activeSession.status === 'completed' ? (
                <View style={[styles.section, { flexDirection: 'row', gap: 12 }]}>
                  <Pressable style={styles.undoButton} onPress={handleUndoCompletion}>
                    <Text style={styles.undoButtonText}>완료 취소</Text>
                  </Pressable>
                </View>
              ) : null}
            </>
          ) : null}
        </ScrollView>

        {activeTimeSet ? (
          <View style={[styles.timeSetBanner, activeTimeSet.isPreparing && styles.timeSetBannerPreparing]}>
            <View>
              <Text style={styles.timeSetBannerTitle}>
                {activeTimeSet.isPreparing ? '준비하세요!' : activeTimeSet.exerciseName}
              </Text>
              <Text style={styles.timeSetBannerSubtitle}>
                {activeTimeSet.isPreparing ? '준비 시간 ' : '남은 시간 '}
                {formatCountdown(activeTimeSet.remaining)}
              </Text>
            </View>
            <Pressable style={styles.timeSetCancelButton} onPress={handleCancelTimeSet}>
              <Text style={styles.timeSetCancelText}>취소</Text>
            </Pressable>
          </View>
        ) : null}

        <RestTimerDock
          restTimer={
            restTimer.restTimer ??
            (coachVisible && coachSteps[coachIndex]?.id === 'alarm-settings'
              ? {
                exerciseName: '휴식 시간 (예시)',
                secondsRemaining: 90,
                duration: 90,
                setId: 'tutorial',
                exerciseId: 'tutorial',
                expiresAt: Date.now() + 90000,
              }
              : null)
          }
          restCompleteMessage={restTimer.restCompleteMessage}
          onRestart={restartRestTimer}
          onAdjust={adjustRestTimer}
          onSkip={skipRestTimer}
          onDismissMessage={dismissRestMessage}
          alarmSoundEnabled={alarmSoundEnabled}
          onToggleAlarm={() => {
            setAlarmSoundEnabled((prev) => {
              const next = !prev;
              AsyncStorage.setItem(ALARM_SOUND_STORAGE_KEY, String(next)).catch(console.error);
              return next;
            });
          }}
          alarmVolume={alarmVolume}
          onSelectAlarmVolume={handleSelectAlarmVolume}
          oneHandEnabled={oneHandEnabled}
          preferLeftHand={preferLeftHand}
          vibrationDurationMs={restVibrationDuration}
          vibrationOptions={REST_VIBRATION_OPTIONS}
          onSelectVibrationDuration={handleSelectVibrationDuration}
          defaultRestSeconds={defaultRestSeconds}
          onAdjustDefaultRestSeconds={handleAdjustDefaultRestSeconds}
          settingsRef={timerSettingsRef}
        />

        {activeSession && activeSession.status === 'in-progress' ? (
          <View style={styles.bottomActionBar}>
            <Pressable
              ref={completeNextButtonRef}
              onPress={handleCompleteNextPendingSet}
              style={[
                styles.bottomActionButton,
                (!hasPendingSets || !activeSession) && styles.bottomActionButtonDisabled,
              ]}
              disabled={!hasPendingSets || !activeSession}
            >
              <Text
                style={[
                  styles.bottomActionButtonText,
                  (!hasPendingSets || !activeSession) && styles.bottomActionButtonTextDisabled,
                ]}
              >
                {showWarmupPrompt ? '웜업 휴식' : '다음 세트 완료'}
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      <DayPickerModal
        visible={dayPickerVisible && Boolean(selectedProgram)}
        programName={selectedProgram?.name ?? ''}
        days={orderedSelectedProgramDays}
        selectedDayId={selectedDayId}
        onSelect={handleSelectDayFromPicker}
        onClose={() => setDayPickerVisible(false)}
      />
      <ProgramPickerModal
        visible={programPickerVisible}
        programs={programs}
        selectedProgramId={selectedProgramId}
        selectedDayId={selectedDayId}
        onSelectProgram={handleSelectProgramFromPicker}
        onSelectDay={handleSelectDayFromPicker}
        onClose={() => setProgramPickerVisible(false)}
      />
      <AddExerciseModal
        visible={addExerciseVisible}
        name={newExerciseName}
        metricType={newExerciseMetricType}
        sets={newExerciseSets}
        reps={newExerciseReps}
        weight={newExerciseWeight}
        onChangeName={handleChangeNewExerciseName}
        onSelectMetricType={handleSelectNewExerciseMetricType}
        onSelectSets={setNewExerciseSets}
        onSelectReps={setNewExerciseReps}
        onSelectWeight={setNewExerciseWeight}
        onClose={handleCloseAddExerciseModal}
        onSubmit={handleConfirmAddExercise}
        recommendedExercises={allExerciseNames}
      />
      <Modal
        visible={completionIntensityModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCompletionIntensityModalVisible(false)}
      >
        <View style={styles.addExerciseOverlay}>
          <Pressable style={styles.addExerciseBackdrop} onPress={() => setCompletionIntensityModalVisible(false)} />
          <View style={styles.addExerciseCard}>
            <Text style={styles.addExerciseTitle}>운동 강도 선택</Text>
            <Text style={styles.addExerciseSubtitle}>
              오늘 운동 강도를 선택하면 바로 운동 완료 처리됩니다.
            </Text>
            <View style={[styles.addExerciseSection, styles.completionIntensitySection]}>
              <View style={styles.intensityRow}>
                {INTENSITY_OPTIONS.map((option) => (
                  <Pressable
                    key={option.value}
                    style={[styles.intensityChip, isCompletingSession && styles.intensityChipDisabled]}
                    onPress={() => {
                      void handleSelectCompletionIntensity(option.value);
                    }}
                    disabled={isCompletingSession}
                  >
                    <Text style={[styles.intensityChipText, isCompletingSession && styles.intensityChipTextDisabled]}>
                      {option.label}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </View>
            <View style={styles.addExerciseActions}>
              <Pressable
                style={styles.addExerciseCancel}
                onPress={() => setCompletionIntensityModalVisible(false)}
                disabled={isCompletingSession}
              >
                <Text style={styles.addExerciseCancelText}>나중에</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <Modal
        visible={completeWithTimeModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setCompleteWithTimeModalVisible(false)}
      >
        <View style={styles.addExerciseOverlay}>
          <Pressable style={styles.addExerciseBackdrop} onPress={() => setCompleteWithTimeModalVisible(false)} />
          <View style={styles.addExerciseCard}>
            <Text style={styles.addExerciseTitle}>완료 시간 설정</Text>
            <Text style={styles.addExerciseSubtitle}>
              운동을 마친 시간(HH:MM)을 입력해주세요.
            </Text>
            <View style={styles.addExerciseField}>
              <Text style={styles.addExerciseLabel}>종료 시간</Text>
              <TextInput
                style={styles.addExerciseInput}
                value={manualFinishTime}
                onChangeText={setManualFinishTime}
                placeholder="HH:MM"
                placeholderTextColor="#6B7280"
                keyboardType="numbers-and-punctuation"
                autoFocus
                maxLength={5}
              />
            </View>
            <View style={styles.addExerciseActions}>
              <Pressable
                style={styles.addExerciseCancel}
                onPress={() => setCompleteWithTimeModalVisible(false)}
              >
                <Text style={styles.addExerciseCancelText}>취소</Text>
              </Pressable>
              <Pressable
                style={styles.addExerciseSubmit}
                onPress={handleConfirmManualCompletion}
              >
                <Text style={styles.addExerciseSubmitText}>완료</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
      <SetAdjustModal
        data={editingSetData}
        onChangeValue={handleModalCommitMetric}
        onReset={handleModalResetProgress}
        onDismiss={handleDismissEditingSet}
      />
      <ChangeSessionDateModal
        session={dateChangeSession}
        onConfirm={handleConfirmSessionDateChange}
        onDismiss={() => setDateChangeSession(null)}
      />
      <ChoiceModal prompt={choicePrompt} onDismiss={() => setChoicePrompt(null)} />
      <PreviousSessionModal
        session={previousRecordsFocusId ? previousSessionForDay : null}
        focusProgramExerciseId={previousRecordsFocusId}
        onDismiss={() => setPreviousRecordsFocusId(null)}
      />
    </SafeAreaView>
  );

  return (
    <SwipeableTabContainer currentTab="Workout" navigation={tabNavigation}>
      {content}
      <CoachMarksOverlay
        key={`coach-overlay-${coachOverlayVersion}`}
        visible={coachVisible && coachSteps.length > 0 && !isScrolling}
        steps={coachSteps}
        currentIndex={coachIndex}
        onNext={handleCoachNext}
        onSkip={handleCoachSkip}
      />
    </SwipeableTabContainer>
  );
};

type AddExerciseModalProps = {
  visible: boolean;
  name: string;
  metricType: AddExerciseMetricMode;
  sets: number;
  reps: number;
  weight: number;
  onChangeName: (value: string) => void;
  onSelectMetricType: (value: AddExerciseMetricMode) => void;
  onSelectSets: (value: number) => void;
  onSelectReps: (value: number) => void;
  onSelectWeight: (value: number) => void;
  onClose: () => void;
  onSubmit: () => void;
  recommendedExercises: string[];
};

const AddExerciseModal: React.FC<AddExerciseModalProps> = ({
  visible,
  name,
  metricType,
  sets,
  reps,
  weight,
  onChangeName,
  onSelectMetricType,
  onSelectSets,
  onSelectReps,
  onSelectWeight,
  onClose,
  onSubmit,
  recommendedExercises,
}) => {
  const { height: windowHeight } = useWindowDimensions();
  if (!visible) {
    return null;
  }
  const maxModalHeight = Math.max(420, Math.min(windowHeight - 48, 760));
  const canSubmit = name.trim().length > 0;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.addExerciseOverlay}>
        <Pressable style={styles.addExerciseBackdrop} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.addExerciseKeyboardAvoid}
        >
          <View style={[styles.addExerciseCard, { maxHeight: maxModalHeight }]}>
            <ScrollView
              style={styles.addExerciseScroll}
              contentContainerStyle={styles.addExerciseScrollContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.addExerciseTitle}>자유 운동 추가</Text>

              <View style={styles.addExerciseField}>
                <Text style={styles.addExerciseLabel}>운동 이름</Text>
                <TextInput
                  style={styles.addExerciseInput}
                  placeholder="예: 플랭크"
                  placeholderTextColor="#6B7280"
                  value={name}
                  onChangeText={onChangeName}
                  autoFocus
                />
                {recommendedExercises.length > 0 ? (
                  <View style={styles.addExerciseChipRow}>
                    {recommendedExercises.slice(0, 8).map((exerciseName) => (
                      <Pressable
                        key={exerciseName}
                        style={[
                          styles.addExerciseChip,
                          name === exerciseName && styles.addExerciseChipActive,
                        ]}
                        onPress={() => onChangeName(exerciseName)}
                      >
                        <Text
                          style={[
                            styles.addExerciseChipText,
                            name === exerciseName && styles.addExerciseChipTextActive,
                          ]}
                        >
                          {exerciseName}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
              </View>

              <View style={styles.addExerciseField}>
                <Text style={styles.addExerciseLabel}>운동 타입</Text>
                <View style={styles.addExerciseChipRow}>
                  <Pressable
                    style={[
                      styles.addExerciseChip,
                      metricType === 'weight' && styles.addExerciseChipActive,
                    ]}
                    onPress={() => onSelectMetricType('weight')}
                  >
                    <Text
                      style={[
                        styles.addExerciseChipText,
                        metricType === 'weight' && styles.addExerciseChipTextActive,
                      ]}
                    >
                      무게형
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.addExerciseChip,
                      metricType === 'reps' && styles.addExerciseChipActive,
                    ]}
                    onPress={() => onSelectMetricType('reps')}
                  >
                    <Text
                      style={[
                        styles.addExerciseChipText,
                        metricType === 'reps' && styles.addExerciseChipTextActive,
                      ]}
                    >
                      반복형
                    </Text>
                  </Pressable>
                  <Pressable
                    style={[
                      styles.addExerciseChip,
                      metricType === 'time' && styles.addExerciseChipActive,
                    ]}
                    onPress={() => onSelectMetricType('time')}
                  >
                    <Text
                      style={[
                        styles.addExerciseChipText,
                        metricType === 'time' && styles.addExerciseChipTextActive,
                      ]}
                    >
                      시간형
                    </Text>
                  </Pressable>
                </View>
              </View>

              <View style={styles.addExerciseField}>
                <Text style={styles.addExerciseLabel}>세트 수</Text>
                <NumericStepper
                  value={sets}
                  min={1}
                  max={12}
                  step={1}
                  onChange={onSelectSets}
                  orientation="horizontal"
                  size="compact"
                />
                <View style={[styles.addExerciseChipRow, styles.addExerciseSetChipRow]}>
                  {CHIP_OPTIONS.sets.map((option) => (
                    <Pressable
                      key={option}
                      style={[
                        styles.addExerciseChip,
                        styles.addExerciseSetChip,
                        sets === option && styles.addExerciseChipActive,
                      ]}
                      onPress={() => onSelectSets(option)}
                    >
                      <Text
                        style={[
                          styles.addExerciseChipText,
                          styles.addExerciseSetChipText,
                          sets === option && styles.addExerciseChipTextActive,
                        ]}
                      >
                        {option}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              <View style={styles.addExerciseField}>
                <Text style={styles.addExerciseLabel}>{metricType === 'time' ? '시간(초)' : '반복 횟수'}</Text>
                <NumericStepper
                  value={reps}
                  min={1}
                  max={metricType === 'time' ? 600 : 50}
                  step={1}
                  onChange={onSelectReps}
                  orientation="horizontal"
                  size="compact"
                />
                <View style={styles.addExerciseChipRow}>
                  {(metricType === 'time' ? CHIP_OPTIONS.time : CHIP_OPTIONS.reps).map((option) => (
                    <Pressable
                      key={option}
                      style={[
                        styles.addExerciseChip,
                        reps === option && styles.addExerciseChipActive,
                      ]}
                      onPress={() => onSelectReps(option)}
                    >
                      <Text
                        style={[
                          styles.addExerciseChipText,
                          reps === option && styles.addExerciseChipTextActive,
                        ]}
                      >
                        {metricType === 'time' ? `${option}초` : `${option}회`}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </View>
              {metricType === 'weight' ? (
                <View style={styles.addExerciseField}>
                  <Text style={styles.addExerciseLabel}>중량</Text>
                  <NumericStepper
                    value={weight}
                    min={0}
                    max={300}
                    step={2.5}
                    onChange={onSelectWeight}
                    orientation="horizontal"
                    size="compact"
                  />
                  <View style={styles.addExerciseChipRow}>
                    {CHIP_OPTIONS.weight.map((option) => (
                      <Pressable
                        key={option}
                        style={[
                          styles.addExerciseChip,
                          Math.abs(weight - option) < 0.01 && styles.addExerciseChipActive,
                        ]}
                        onPress={() => onSelectWeight(option)}
                      >
                        <Text
                          style={[
                            styles.addExerciseChipText,
                            Math.abs(weight - option) < 0.01 && styles.addExerciseChipTextActive,
                          ]}
                        >
                          {option}kg
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </View>
              ) : null}
            </ScrollView>
            <View style={styles.addExerciseFooter}>
              <View style={styles.addExerciseActions}>
                <Pressable style={styles.addExerciseCancel} onPress={onClose}>
                  <Text style={styles.addExerciseCancelText}>취소</Text>
                </Pressable>
                <Pressable
                  style={[styles.addExerciseSubmit, !canSubmit && styles.addExerciseSubmitDisabled]}
                  onPress={onSubmit}
                  disabled={!canSubmit}
                >
                  <Text
                    style={[
                      styles.addExerciseSubmitText,
                      !canSubmit && styles.addExerciseSubmitTextDisabled,
                    ]}
                  >
                    추가
                  </Text>
                </Pressable>
              </View>
            </View>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
};

export default WorkoutLogScreen;
