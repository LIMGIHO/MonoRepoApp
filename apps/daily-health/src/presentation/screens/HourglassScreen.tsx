import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, Text, Vibration, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import * as Notifications from 'expo-notifications';
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Accelerometer, Gyroscope } from 'expo-sensors';

import { HourglassTimerService } from '../../application/services/hourglassTimerService';
import { appStorageHourglassRepository } from '../../infrastructure/storage/appStorageHourglassRepository';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { createFlipDetector, observeGravity } from '../../domain/hourglass/flipDetector';
import { createGravityFilter, observeAcceleration } from '../../domain/hourglass/gravityFilter';
import { createYawFlipDetector, observeYaw } from '../../domain/hourglass/yawFlipDetector';
import { resolveInversion } from '../../domain/hourglass/viewOrientation';
import { createIdleTimer, DEFAULT_HOURGLASS_DURATION_MS, type TimerState } from '../../domain/hourglass/timerMachine';
import type { HourglassStartTrigger } from '../../domain/hourglass/history';
import type { RootStackParamList } from '../navigation/types';
import { buildRoundBoard, todayBounds, type HourglassRoundBoard } from '../../domain/hourglass/recentRuns';
import {
  buildVibrationPattern,
  DEFAULT_SOUND_DURATION_MS,
  DEFAULT_VIBRATION_DURATION_MS,
  parseAlarmDuration,
} from '../../domain/hourglass/alarmSettings';
import { HourglassVisual } from '../components/hourglassVisual';
import { HourglassRecentRuns } from '../components/HourglassRecentRuns';
import { HourglassSettingsModal } from '../components/HourglassSettingsModal';
import { HourglassGestureIntro } from '../components/HourglassGestureIntro';
import { HourglassDurationInput } from '../components/HourglassDurationInput';
import { DURATION_PRESETS, MAX_DURATION_MS, MIN_DURATION_MS } from '../../domain/hourglass/durationInput';

type Props = NativeStackScreenProps<RootStackParamList, 'Hourglass'>;

Notifications.setNotificationHandler({
  // 앱을 보고 있을 때는 화면에서 직접 소리·진동을 내므로 알림을 띄우지도,
  // 목록에 남기지도 않는다. 라운드마다 상태표시줄에 쌓이는 것을 막는다.
  handleNotification: async (notification) => {
    const isHourglassCompletion = notification.request.content.data?.kind === 'hourglass-completion';
    if (isHourglassCompletion && AppState.currentState === 'active') {
      return {
        shouldShowBanner: false,
        shouldShowList: false,
        shouldPlaySound: false,
        shouldSetBadge: false,
      };
    }
    return {
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    };
  },
});

const KEEP_AWAKE_TAG = 'hourglass-run';
const PHYSICAL_TRIGGER_COOLDOWN_MS = 1_200;
const COMPLETION_NOTIFICATION_ID = 'hourglass-completion';
const RECENT_RUN_LIMIT = 5;
const COMPLETION_SOUND_ASSET = require('../../../assets/rest-alarm-whistle.wav');

const createId = (): string =>
  typeof globalThis.crypto?.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

const formatDuration = (durationMs: number): string => {
  const seconds = Math.ceil(Math.max(0, durationMs) / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  const remainingSeconds = seconds % 60;
  return hours > 0
    ? `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`
    : `${String(minutes).padStart(2, '0')}:${String(remainingSeconds).padStart(2, '0')}`;
};

const formatDurationPicker = (durationMs: number): [string, string, string] => {
  const seconds = Math.max(0, Math.round(durationMs / 1_000));
  return [
    String(Math.floor(seconds / 3_600)).padStart(2, '0'),
    String(Math.floor((seconds % 3_600) / 60)).padStart(2, '0'),
    String(seconds % 60).padStart(2, '0'),
  ];
};

export const HourglassScreen: React.FC<Props> = ({ navigation }) => {
  // 스택은 다른 화면을 띄워도 이 화면을 언마운트하지 않는다. 포커스로 묶지 않으면
  // 기록·시작 화면을 보는 동안 폰을 돌린 것까지 알람으로 잡힌다.
  const isFocused = useIsFocused();
  const service = useRef(new HourglassTimerService(appStorageHourglassRepository, createId)).current;
  const notificationId = useRef<string | null>(null);
  const detector = useRef(createFlipDetector()).current;
  const yawDetector = useRef(createYawFlipDetector()).current;
  const gravity = useRef(createGravityFilter()).current;
  const lastPhysicalTriggerAt = useRef(0);
  const completionSound = useRef<Audio.Sound | null>(null);
  // 예약과 취소가 겹치면 취소가 끝난 뒤 이전 예약이 되살아난다. 한 줄로 세운다.
  const notificationQueue = useRef<Promise<void>>(Promise.resolve());
  const stateRef = useRef<TimerState>(createIdleTimer(DEFAULT_HOURGLASS_DURATION_MS));
  const previousStatus = useRef<TimerState['status']>('idle');
  const selectedDurationRef = useRef(DEFAULT_HOURGLASS_DURATION_MS);
  const faceFlipRef = useRef(true);
  const verticalInversionRef = useRef(true);
  const [state, setState] = useState<TimerState>(stateRef.current);
  const [selectedDurationMs, setSelectedDurationMs] = useState(DEFAULT_HOURGLASS_DURATION_MS);
  const [now, setNow] = useState(Date.now());
  const [faceFlipEnabled, setFaceFlipEnabled] = useState(true);
  const [verticalInversionEnabled, setVerticalInversionEnabled] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  // 기기가 뒤집히면 화면도 사용자 기준으로 뒤집혀 보이므로 모래가 위로 흐르는 것처럼 보인다.
  const [deviceInverted, setDeviceInverted] = useState(false);
  const invertedRef = useRef(false);
  const normalizedYRef = useRef(0);

  // 10Hz로 같은 값을 계속 밀어넣지 않도록 실제 변화만 반영하고, 어느 신호가
  // 방향을 바꿨는지 남긴다. 어긋났다는 제보가 오면 이 기록으로 판단한다.
  const applyInverted = useCallback((next: boolean, source: string, detail?: number) => {
    if (invertedRef.current === next) return;
    invertedRef.current = next;
    setDeviceInverted(next);
    if (__DEV__) {
      console.log('[invert]', JSON.stringify({ next, source, ny: detail ?? null }));
    }
  }, []);
  const [settingsVisible, setSettingsVisible] = useState(false);
  const [introVisible, setIntroVisible] = useState(false);
  const [durationInputVisible, setDurationInputVisible] = useState(false);
  const [soundDurationMs, setSoundDurationMs] = useState(DEFAULT_SOUND_DURATION_MS);
  const [vibrationDurationMs, setVibrationDurationMs] = useState(DEFAULT_VIBRATION_DURATION_MS);
  const soundDurationRef = useRef(DEFAULT_SOUND_DURATION_MS);
  const vibrationDurationRef = useRef(DEFAULT_VIBRATION_DURATION_MS);
  const soundStopTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [board, setBoard] = useState<HourglassRoundBoard>({ totalRounds: 0, entries: [] });
  const [boardNotice, setBoardNotice] = useState<string | null>(null);

  const loadBoard = useCallback(async () => {
    try {
      const { start, end } = todayBounds(Date.now());
      const runs = await appStorageHourglassRepository.getRunsBetween(start, end);
      setBoard(buildRoundBoard(runs, RECENT_RUN_LIMIT));
      setBoardNotice(null);
    } catch (error) {
      console.warn('[HourglassScreen] round board load failed', error);
      setBoardNotice('오늘 기록을 불러오지 못했어요.');
    }
  }, []);

  const selectDuration = useCallback((durationMs: number) => {
    selectedDurationRef.current = durationMs;
    setSelectedDurationMs(durationMs);
  }, []);

  const applyState = useCallback((next: TimerState) => {
    stateRef.current = next;
    setState(next);
    if (next.status === 'idle') {
      selectedDurationRef.current = next.configuredDurationMs;
      setSelectedDurationMs(next.configuredDurationMs);
    }
  }, []);

  const enqueueNotificationWork = useCallback((work: () => Promise<void>): Promise<void> => {
    const next = notificationQueue.current.then(work, work);
    notificationQueue.current = next.catch(() => { /* 다음 작업까지 막지 않는다 */ });
    return next;
  }, []);

  // 예약분과 이미 내려온 알림을 함께 정리해야 라운드마다 상태표시줄에 쌓이지 않는다.
  const cancelCompletionNotificationNow = useCallback(async () => {
    if (notificationId.current) {
      await Notifications.cancelScheduledNotificationAsync(notificationId.current);
      notificationId.current = null;
    }
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled
      .filter((notification) => notification.content.data?.kind === 'hourglass-completion')
      .map((notification) => Notifications.cancelScheduledNotificationAsync(notification.identifier)));

    const presented = await Notifications.getPresentedNotificationsAsync();
    await Promise.all(presented
      .filter((notification) => notification.request.content.data?.kind === 'hourglass-completion')
      .map((notification) => Notifications.dismissNotificationAsync(notification.request.identifier)));
  }, []);

  const cancelCompletionNotification = useCallback(
    () => enqueueNotificationWork(cancelCompletionNotificationNow),
    [cancelCompletionNotificationNow, enqueueNotificationWork],
  );

  // 완료 순간에 에셋을 받아오면 그때의 네트워크 상태에 소리가 걸린다.
  // 화면에 들어올 때 한 번만 올려두고 재생만 반복한다.
  useEffect(() => {
    let cancelled = false;
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
      interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
      shouldDuckAndroid: true,
    })
      .then(() => Audio.Sound.createAsync(COMPLETION_SOUND_ASSET, { volume: 1 }))
      .then(({ sound }) => {
        if (cancelled) {
          void sound.unloadAsync();
          return;
        }
        completionSound.current = sound;
      })
      .catch((error) => {
        console.warn('[HourglassScreen] completion sound preload failed', error);
      });

    return () => {
      cancelled = true;
      const sound = completionSound.current;
      completionSound.current = null;
      void sound?.unloadAsync();
    };
  }, []);

  // 설정한 시간만큼만 울리고 스스로 멈춘다. 0초면 아무것도 재생하지 않는다.
  const playCompletionSound = useCallback(async () => {
    const durationMs = soundDurationRef.current;
    if (durationMs <= 0) return;

    try {
      if (soundStopTimeout.current) {
        clearTimeout(soundStopTimeout.current);
        soundStopTimeout.current = null;
      }

      let sound = completionSound.current;
      if (!sound) {
        // 미리 올리기가 실패했더라도 완료음은 포기하지 않는다.
        const created = await Audio.Sound.createAsync(COMPLETION_SOUND_ASSET, { volume: 1 });
        sound = created.sound;
        completionSound.current = sound;
      }

      await sound.setIsLoopingAsync(true);
      await sound.setPositionAsync(0);
      await sound.playAsync();

      soundStopTimeout.current = setTimeout(() => {
        soundStopTimeout.current = null;
        completionSound.current?.stopAsync().catch(() => { /* 이미 멈춘 경우는 무시 */ });
      }, durationMs);
    } catch (error) {
      console.warn('[HourglassScreen] completion sound failed', error);
    }
  }, []);

  useEffect(() => () => {
    if (soundStopTimeout.current) {
      clearTimeout(soundStopTimeout.current);
      soundStopTimeout.current = null;
    }
    Vibration.cancel();
  }, []);

  const scheduleCompletionNotification = useCallback((endAt: number) => enqueueNotificationWork(async () => {
    await cancelCompletionNotificationNow();
    const current = await Notifications.getPermissionsAsync();
    const permission = current.granted ? current : await Notifications.requestPermissionsAsync();
    if (!permission.granted) {
      setNotice('알림 권한이 없어 앱을 보고 있을 때만 완료 소리·진동을 알려드릴 수 있어요.');
      return;
    }
    // 소리를 '끄기'로 둔 사람에게 백그라운드에서만 소리가 나면 설정이 거짓말이 된다.
    const soundOn = soundDurationRef.current > 0;
    const vibrationOn = vibrationDurationRef.current > 0;
    notificationId.current = await Notifications.scheduleNotificationAsync({
      identifier: COMPLETION_NOTIFICATION_ID,
      content: {
        title: '모래시계 완료',
        body: '설정한 시간이 끝났어요.',
        sound: soundOn ? 'default' : undefined,
        vibrate: vibrationOn ? buildVibrationPattern(vibrationDurationRef.current) : [0],
        data: { kind: 'hourglass-completion' },
      },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(endAt) },
    });
  }), [cancelCompletionNotificationNow, enqueueNotificationWork]);

  const runAction = useCallback(async (
    action: () => Promise<TimerState>,
    { silent = false }: { silent?: boolean } = {},
  ) => {
    try {
      if (!silent) {
        setNotice(null);
      }
      applyState(await action());
    } catch (error) {
      console.warn('[HourglassScreen] timer storage action failed', error);
      setNotice('로컬 기록 저장에 실패했어요. 타이머는 계속 동작하지만 기록은 다시 시도해야 합니다.');
    }
  }, [applyState]);

  useEffect(() => {
    let active = true;
    appStorageHourglassRepository.initialize();
    Promise.all([
      service.restore(Date.now()),
      AppStorage.getPreference('hourglass_face_flip_enabled'),
      AppStorage.getPreference('hourglass_vertical_inversion_enabled'),
      AppStorage.getPreference('hourglass_sound_duration_ms'),
      AppStorage.getPreference('hourglass_vibration_duration_ms'),
      AppStorage.getPreference('hourglass_gesture_intro_seen'),
    ]).then(([restored, faceFlip, verticalInversion, soundDuration, vibrationDuration, introSeen]) => {
      if (!active) return;
      setNow(Date.now());
      applyState(restored);
      faceFlipRef.current = faceFlip !== 'false';
      verticalInversionRef.current = verticalInversion !== 'false';
      setFaceFlipEnabled(faceFlipRef.current);
      setVerticalInversionEnabled(verticalInversionRef.current);
      soundDurationRef.current = parseAlarmDuration(soundDuration, DEFAULT_SOUND_DURATION_MS);
      vibrationDurationRef.current = parseAlarmDuration(vibrationDuration, DEFAULT_VIBRATION_DURATION_MS);
      setSoundDurationMs(soundDurationRef.current);
      setVibrationDurationMs(vibrationDurationRef.current);
      // 처음 들어온 사람에게만 동작을 보여준다.
      setIntroVisible(introSeen !== 'true' && (faceFlipRef.current || verticalInversionRef.current));
    }).catch((error) => {
      console.warn('[HourglassScreen] timer restore failed', error);
      setNotice('저장된 타이머를 불러오지 못했어요.');
    });
    return () => { active = false; };
  }, [applyState, service]);

  useEffect(() => {
    if (state.status !== 'running') return undefined;
    const interval = setInterval(() => {
      const nextNow = Date.now();
      setNow(nextNow);
      runAction(() => service.tick(nextNow), { silent: true });
    }, 250);
    return () => clearInterval(interval);
  }, [runAction, service, state.status]);

  // 화면이 꺼지거나 앱이 뒤로 가면 JS 타이머가 멈춰 남은 시간이 그 자리에 얼어붙는다.
  // 돌아온 즉시 실제 시계로 다시 맞추지 않으면 표시가 갑자기 0으로 튄다.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      const timestamp = Date.now();
      setNow(timestamp);
      if (stateRef.current.status === 'running') {
        runAction(() => service.tick(timestamp), { silent: true });
      }
    });
    return () => subscription.remove();
  }, [runAction, service]);

  // 라운드가 도는 동안 화면이 꺼지면 가속도계도 함께 잠들어 되돌리는 뒤집기를 놓친다.
  useEffect(() => {
    if (state.status !== 'running') return undefined;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch((error) => {
      console.warn('[HourglassScreen] keep awake activation failed', error);
    });
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => { /* 이미 해제된 경우는 무시 */ });
    };
  }, [state.status]);

  useEffect(() => {
    const wasRunning = previousStatus.current === 'running';
    previousStatus.current = state.status;
    if (state.status === 'running') {
      scheduleCompletionNotification(state.endAt).catch((error) => {
        console.warn('[HourglassScreen] completion notification schedule failed', error);
      });
      return;
    }
    cancelCompletionNotification().catch((error) => {
      console.warn('[HourglassScreen] completion notification cancel failed', error);
    });
    if (state.status === 'completed' && wasRunning) {
      const pattern = buildVibrationPattern(vibrationDurationRef.current);
      if (pattern.length > 0) {
        Vibration.vibrate(pattern);
      }
      void playCompletionSound();
    }
  }, [cancelCompletionNotification, playCompletionSound, scheduleCompletionNotification, state.status, state.status === 'running' ? state.endAt : null]);

  // 가속도계와 자이로가 같은 동작을 각각 잡을 수 있으므로 센서 공통 쿨다운을 둔다.
  const handlePhysicalTrigger = useCallback((trigger: Extract<HourglassStartTrigger, 'face_flip' | 'vertical_inversion'>) => {
    const timestamp = Date.now();
    if (timestamp - lastPhysicalTriggerAt.current < PHYSICAL_TRIGGER_COOLDOWN_MS) return;
    lastPhysicalTriggerAt.current = timestamp;
    // 위아래를 뒤집는 동작만 보는 방향을 바꾼다. 앞뒤로 엎는 동작은 위아래를
    // 그대로 두므로 화면도 건드리지 않는다.
    if (trigger === 'vertical_inversion') {
      applyInverted(
        resolveInversion({
          normalizedY: normalizedYRef.current,
          current: invertedRef.current,
          verticalFlipTriggered: true,
        }),
        'vertical_inversion',
        Number(normalizedYRef.current.toFixed(2)),
      );
    }
    Vibration.vibrate(40);
    setNow(timestamp);
    runAction(() => service.restart(trigger, timestamp));
  }, [runAction, service]);

  const motionEnabled = isFocused && (faceFlipEnabled || verticalInversionEnabled);

  // 스위치 하나를 껐다 켤 때마다 재구독하면 구독이 겹치므로, 개별 on/off는 ref로 읽는다.
  useEffect(() => {
    if (!motionEnabled) return undefined;
    let cancelled = false;
    let subscription: ReturnType<typeof Accelerometer.addListener> | null = null;

    Accelerometer.isAvailableAsync().then((available) => {
      if (cancelled) return;
      if (!available) {
        setNotice('이 기기에서는 물리 뒤집기 기능을 사용할 수 없어요.');
        return;
      }
      Accelerometer.setUpdateInterval(100);
      subscription = Accelerometer.addListener(({ x, y, z }) => {
        Object.assign(gravity, observeAcceleration(gravity, { x, y, z }));
        if (!gravity.value) return;

        const observation = observeGravity(detector, { ...gravity.value, now: Date.now() });
        Object.assign(detector, observation.state);
        const estimate = gravity.value;
        const magnitude = Math.sqrt(estimate.x ** 2 + estimate.y ** 2 + estimate.z ** 2);
        normalizedYRef.current = magnitude > 0 ? estimate.y / magnitude : 0;
        applyInverted(
          resolveInversion({ normalizedY: normalizedYRef.current, current: invertedRef.current }),
          'gravity',
          Number(normalizedYRef.current.toFixed(2)),
        );

        if (observation.trigger &&
          ((observation.trigger === 'face_flip' && faceFlipRef.current) ||
            (observation.trigger === 'vertical_inversion' && verticalInversionRef.current))) {
          // 앞뒤 뒤집기는 상하 방향을 바꿀 수도, 그대로 둘 수도 있다(회전축에 따라
          // 다르다). 중력만으로는 구분할 수 없으므로 마지막으로 알던 방향을 지킨다.
          // 어긋나면 사용자가 모래시계를 눌러 바로잡는다.
          handlePhysicalTrigger(observation.trigger);
        }
      });
      if (cancelled) {
        subscription.remove();
        subscription = null;
      }
    }).catch((error) => {
      console.warn('[HourglassScreen] accelerometer unavailable', error);
      setNotice('물리 뒤집기 기능을 사용할 수 없어요.');
    });

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [detector, gravity, handlePhysicalTrigger, motionEnabled]);

  // 책상에 평평히 둔 채 제자리에서 반 바퀴 돌리면 중력 방향이 바뀌지 않아
  // 가속도계로는 볼 수 없다. 이 경우만 자이로의 화면축 회전을 적분해서 판정한다.
  useEffect(() => {
    if (!isFocused || !verticalInversionEnabled) return undefined;
    let cancelled = false;
    let subscription: ReturnType<typeof Gyroscope.addListener> | null = null;

    Gyroscope.isAvailableAsync().then((available) => {
      if (cancelled || !available) return;
      Gyroscope.setUpdateInterval(100);
      subscription = Gyroscope.addListener(({ z }) => {
        const estimate = gravity.value;
        if (!estimate) return;
        const magnitude = Math.sqrt(estimate.x ** 2 + estimate.y ** 2 + estimate.z ** 2);
        if (magnitude === 0) return;

        const observation = observeYaw(yawDetector, {
          rotationRateZ: z,
          flatness: Math.abs(estimate.z / magnitude),
          now: Date.now(),
        });
        Object.assign(yawDetector, observation.state);
        if (observation.trigger && verticalInversionRef.current) {
          // 보는 방향 전환은 handlePhysicalTrigger 한 곳에서만 처리한다.
          handlePhysicalTrigger(observation.trigger);
        }
      });
      if (cancelled) {
        subscription.remove();
        subscription = null;
      }
    }).catch((error) => {
      console.warn('[HourglassScreen] gyroscope unavailable', error);
    });

    return () => {
      cancelled = true;
      subscription?.remove();
    };
  }, [gravity, handlePhysicalTrigger, isFocused, verticalInversionEnabled, yawDetector]);

  const remainingMs = state.status === 'running'
    ? Math.max(0, state.endAt - now)
    : state.status === 'paused'
      ? state.remainingMs
      : state.status === 'completed'
        ? 0
        : selectedDurationMs;
  const plannedDurationMs = state.status === 'idle' ? selectedDurationMs : state.configuredDurationMs;

  const handlePrimary = useCallback(() => {
    const timestamp = Date.now();
    setNow(timestamp);
    if (state.status === 'running') return runAction(() => service.pause(timestamp));
    if (state.status === 'paused') return runAction(() => service.resume(timestamp));
    return runAction(() => service.start(selectedDurationRef.current, 'button', timestamp));
  }, [runAction, service, state.status]);

  // 프리셋·직접 입력·▲▼가 모두 이 길로 들어온다. 저장 응답이 선택값을
  // 되돌리지 않도록 화면 상태와 저장을 분리한다.
  const setDuration = useCallback((durationMs: number) => {
    if (stateRef.current.status === 'running' || stateRef.current.status === 'paused') return;
    const nextDuration = Math.min(MAX_DURATION_MS, Math.max(MIN_DURATION_MS, durationMs));
    if (nextDuration === selectedDurationRef.current) return;
    selectDuration(nextDuration);
    service.changeDuration(nextDuration).catch((error) => {
      console.warn('[HourglassScreen] duration save failed', error);
      setNotice('설정한 시간을 저장하지 못했어요.');
    });
  }, [selectDuration, service]);

  // 연타가 한 번으로 뭉개지지 않도록 최신 값을 ref에서 읽는다.
  const adjustDuration = useCallback((deltaMs: number) => {
    setDuration(selectedDurationRef.current + deltaMs);
  }, [setDuration]);

  // 기록 화면에서 삭제하고 돌아올 수도 있으므로 포커스마다 다시 읽는다.
  useFocusEffect(useCallback(() => { void loadBoard(); }, [loadBoard]));

  // 라운드가 새로 생기거나(runId 변경) 끝날 때(status 변경) 목록이 곧바로 따라와야 한다.
  const activeRunId = state.status === 'idle' ? null : state.runId;
  useEffect(() => { void loadBoard(); }, [activeRunId, loadBoard, state.status]);

  const [hours, minutes, seconds] = formatDurationPicker(selectedDurationMs);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable accessibilityLabel="시작 화면" hitSlop={12} onPress={() => navigation.navigate('StartMode')} style={styles.headerTouch}><Text style={styles.headerButton}>시작 화면</Text></Pressable>
        <View style={styles.headerRight}>
          <Pressable accessibilityLabel="동작 안내 다시 보기" hitSlop={12} onPress={() => setIntroVisible(true)} style={styles.headerTouch}><Text style={styles.headerIcon}>?</Text></Pressable>
          <Pressable accessibilityLabel="뒤집기 설정" hitSlop={12} onPress={() => setSettingsVisible(true)} style={styles.headerTouch}><Text style={styles.headerIcon}>⚙</Text></Pressable>
          <Pressable accessibilityLabel="모래시계 기록" hitSlop={12} onPress={() => navigation.navigate('HourglassHistory')} style={styles.headerTouch}><Text style={styles.headerButton}>기록</Text></Pressable>
        </View>
      </View>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>모래시계</Text>
        <Text style={styles.status}>{state.status === 'running' ? '진행 중' : state.status === 'paused' ? '일시정지' : state.status === 'completed' ? '완료' : '대기'}</Text>
        {/* 평평히 둔 기기의 상하 방향은 센서로 확정할 수 없다. 어긋났을 때
            사용자가 직접 돌려 맞출 수 있는 길을 열어둔다. */}
        <Pressable
          accessibilityLabel="화면 방향 뒤집기"
          onPress={() => applyInverted(!invertedRef.current, 'tap')}
          style={deviceInverted ? styles.inverted : undefined}
        >
          <HourglassVisual
            remainingMs={remainingMs}
            plannedDurationMs={plannedDurationMs}
            running={state.status === 'running'}
            animationTimeMs={now}
            height={196}
          />
        </Pressable>
        {state.status !== 'running' && state.status !== 'paused' ? (
          <Pressable
            accessibilityLabel="시간 직접 입력"
            onPress={() => setDurationInputVisible(true)}
            style={styles.timeTouch}
          >
            <Text style={[styles.time, deviceInverted ? styles.inverted : null]}>{formatDuration(remainingMs)}</Text>
            <Text style={styles.timeHint}>탭해서 직접 입력</Text>
          </Pressable>
        ) : (
          <Text style={[styles.time, deviceInverted ? styles.inverted : null]}>{formatDuration(remainingMs)}</Text>
        )}
        {state.status !== 'running' && state.status !== 'paused' && (
          <View style={styles.presetRow}>
            {DURATION_PRESETS.map((preset) => (
              <Pressable
                key={preset.ms}
                accessibilityLabel={`${preset.label} 설정`}
                accessibilityState={{ selected: selectedDurationMs === preset.ms }}
                onPress={() => setDuration(preset.ms)}
                style={[styles.preset, selectedDurationMs === preset.ms && styles.presetSelected]}
              >
                <Text style={[styles.presetText, selectedDurationMs === preset.ms && styles.presetTextSelected]}>
                  {preset.label}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
        {state.status !== 'running' && state.status !== 'paused' && (
          <View style={styles.durationPicker}>
            {[
              ['시간', hours, 3_600_000],
              ['분', minutes, 60_000],
              ['초', seconds, 1_000],
            ].map(([label, value, unitMs]) => (
              <View key={label as string} style={styles.durationUnit}>
                <Pressable
                  accessibilityLabel={`${label as string}늘리기`}
                  hitSlop={12}
                  onPress={() => adjustDuration(unitMs as number)}
                  style={styles.durationArrowButton}
                >
                  <Text style={styles.durationArrow}>▲</Text>
                </Pressable>
                <Text style={styles.durationValue}>{value as string}</Text>
                <Text style={styles.durationLabel}>{label as string}</Text>
                <Pressable
                  accessibilityLabel={`${label as string} 줄이기`}
                  hitSlop={12}
                  onPress={() => adjustDuration(-(unitMs as number))}
                  style={styles.durationArrowButton}
                >
                  <Text style={styles.durationArrow}>▼</Text>
                </Pressable>
              </View>
            ))}
          </View>
        )}
        <Pressable onPress={() => void handlePrimary()} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>{state.status === 'running' ? '일시정지' : state.status === 'paused' ? '재개' : state.status === 'completed' ? '다음 알람 시작' : '시작'}</Text>
        </Pressable>
        <View style={styles.secondaryActions}>
          <Pressable onPress={() => void runAction(() => service.reset(Date.now()))} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>초기화</Text></Pressable>
          <Pressable onPress={() => void runAction(() => service.restart('button', Date.now()))} style={styles.secondaryButton}><Text style={styles.secondaryButtonText}>재시작</Text></Pressable>
        </View>
        {notice && <Text style={styles.notice}>{notice}</Text>}
      </ScrollView>
      {/* 타이머 UI와 같은 스크롤 영역에 두면 피커가 나타나는 정지 상태에서 화면
          밖으로 밀려 사라진다. 기록은 항상 보이도록 아래에 고정한다. */}
      <HourglassRecentRuns
        board={board}
        notice={boardNotice}
        faceFlipEnabled={faceFlipEnabled}
        verticalInversionEnabled={verticalInversionEnabled}
      />
      <HourglassSettingsModal
        visible={settingsVisible}
        faceFlipEnabled={faceFlipEnabled}
        verticalInversionEnabled={verticalInversionEnabled}
        onChangeFaceFlip={(value) => {
          faceFlipRef.current = value;
          setFaceFlipEnabled(value);
          AppStorage.setPreference('hourglass_face_flip_enabled', String(value)).catch(() => setNotice('설정을 저장하지 못했어요.'));
        }}
        onChangeVerticalInversion={(value) => {
          verticalInversionRef.current = value;
          setVerticalInversionEnabled(value);
          AppStorage.setPreference('hourglass_vertical_inversion_enabled', String(value)).catch(() => setNotice('설정을 저장하지 못했어요.'));
        }}
        soundDurationMs={soundDurationMs}
        vibrationDurationMs={vibrationDurationMs}
        onChangeSoundDuration={(value) => {
          soundDurationRef.current = value;
          setSoundDurationMs(value);
          AppStorage.setPreference('hourglass_sound_duration_ms', String(value)).catch(() => setNotice('설정을 저장하지 못했어요.'));
        }}
        onChangeVibrationDuration={(value) => {
          vibrationDurationRef.current = value;
          setVibrationDurationMs(value);
          AppStorage.setPreference('hourglass_vibration_duration_ms', String(value)).catch(() => setNotice('설정을 저장하지 못했어요.'));
        }}
        onClose={() => setSettingsVisible(false)}
      />
      <HourglassDurationInput
        visible={durationInputVisible}
        durationMs={selectedDurationMs}
        onSubmit={setDuration}
        onClose={() => setDurationInputVisible(false)}
      />
      <HourglassGestureIntro
        visible={introVisible}
        faceFlipEnabled={faceFlipEnabled}
        verticalInversionEnabled={verticalInversionEnabled}
        onClose={(dontShowAgain) => {
          setIntroVisible(false);
          if (!dontShowAgain) return;
          AppStorage.setPreference('hourglass_gesture_intro_seen', 'true').catch(() => { /* 다음에 다시 보여도 무해하다 */ });
        }}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: '#050607' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  headerTouch: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  headerIcon: { color: '#B7F7D0', fontSize: 20, fontWeight: '700' },
  headerButton: { color: '#B7F7D0', fontSize: 15, fontWeight: '600' },
  scroll: { flex: 1 },
  content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '700' },
  status: { color: '#9CA3AF', fontSize: 15, marginTop: 12 },
  timeTouch: { alignItems: 'center' },
  timeHint: { color: '#6B7280', fontSize: 11, marginTop: -4, marginBottom: 6 },
  presetRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 7, marginBottom: 14 },
  preset: { borderWidth: 1, borderColor: '#374151', borderRadius: 999, paddingHorizontal: 13, paddingVertical: 9 },
  presetSelected: { backgroundColor: '#27AE60', borderColor: '#27AE60' },
  presetText: { color: '#D1D5DB', fontSize: 13, fontWeight: '600' },
  presetTextSelected: { color: '#04140A' },
  time: { color: '#F3FFF8', fontSize: 50, fontVariant: ['tabular-nums'], fontWeight: '700', marginVertical: 10 },
  inverted: { transform: [{ rotate: '180deg' }] },
  durationPicker: { flexDirection: 'row', gap: 22, marginBottom: 20 },
  durationUnit: { alignItems: 'center', minWidth: 50 },
  durationArrowButton: { alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 56 },
  durationArrow: { color: '#B7F7D0', fontSize: 18 },
  durationValue: { color: '#FFFFFF', fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] },
  durationLabel: { color: '#9CA3AF', fontSize: 12, marginVertical: 4 },
  primaryButton: { width: '100%', backgroundColor: '#27AE60', borderRadius: 16, alignItems: 'center', paddingVertical: 18 },
  primaryButtonText: { color: '#04140A', fontSize: 18, fontWeight: '800' },
  secondaryActions: { flexDirection: 'row', gap: 12, marginTop: 14 },
  secondaryButton: { borderWidth: 1, borderColor: '#374151', borderRadius: 12, paddingHorizontal: 20, paddingVertical: 12 },
  secondaryButtonText: { color: '#D1D5DB', fontWeight: '600' },
  notice: { color: '#FDE68A', fontSize: 12, textAlign: 'center', marginTop: 12 },
});
