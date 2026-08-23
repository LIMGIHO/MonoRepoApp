import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import { AppState, Platform, Vibration } from 'react-native';
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
// @ts-ignore
import PipAndroid from 'pip-android';

import type { WorkoutExerciseLog } from '../../../../domain/entities/workoutLog';
import type { RestTimerState } from '../types';

const COMPLETE_MESSAGE = '휴식이 끝났어요! 다음 세트를 진행하세요.';
const RETRY_PENDING_MESSAGE = '휴식 종료 알림 재생 대기 중… 앱으로 돌아오면 다시 알림합니다.';
const REST_TIMER_STORAGE_KEY = 'daily-health/rest-timer-state';
const ALARM_RETRY_DELAY_MS = 1200;
const ALARM_RETRY_WINDOW_MS = 120000;
const REST_ALARM_ASSET = require('../../../../../assets/rest-alarm-whistle.wav');
type AlarmRetryCause = 'audio_interrupted' | 'play_failed';
type UseRestTimerOptions = {
  consumeExternalAlarm?: (windowMs?: number) => boolean;
};

let persistedRestTimer: RestTimerState | null = null;

const restoreTimerState = (state: RestTimerState | null): RestTimerState | null => {
  if (!state) {
    return null;
  }
  const remaining = Math.max(0, Math.round((state.expiresAt - Date.now()) / 1000));
  if (remaining <= 0) {
    return null;
  }
  return { ...state, secondsRemaining: remaining };
};

const restorePersistedRestTimer = (): RestTimerState | null => restoreTimerState(persistedRestTimer);

const persistRestTimerState = async (state: RestTimerState | null) => {
  try {
    if (!state) {
      await AsyncStorage.removeItem(REST_TIMER_STORAGE_KEY);
      return;
    }
    await AsyncStorage.setItem(REST_TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('[RestTimer] Failed to persist state', error);
  }
};

const buildVibrationPattern = (durationMs: number): number[] => {
  const pattern: number[] = [0];
  let remaining = durationMs;
  while (remaining > 0) {
    const pulse = Math.min(320, remaining);
    pattern.push(pulse);
    remaining -= pulse;
    if (remaining <= 0) {
      break;
    }
    const pause = Math.min(140, remaining);
    pattern.push(pause);
    remaining -= pause;
  }
  return pattern;
};

export const useRestTimer = (
  alarmSoundEnabled: boolean,
  vibrationDurationMs: number,
  alarmVolume: number,
  options: UseRestTimerOptions = {}
) => {
  const { consumeExternalAlarm } = options;
  const [restTimerState, setRestTimerState] = useState<RestTimerState | null>(() => restorePersistedRestTimer());
  const [restCompleteMessage, setRestCompleteMessage] = useState<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alarmRetryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const alarmStopTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAlarmDeadlineRef = useRef<number | null>(null);
  const pendingAlarmCauseRef = useRef<AlarmRetryCause | null>(null);
  const activeAlarmSoundRef = useRef<Audio.Sound | null>(null);
  const isCreatingAlarmRef = useRef(false);

  const setRestTimer = useCallback((value: SetStateAction<RestTimerState | null>) => {
    setRestTimerState((current) => {
      const next = typeof value === 'function' ? (value as (prev: RestTimerState | null) => RestTimerState | null)(current) : value;
      persistedRestTimer = next ? { ...next } : null;
      persistRestTimerState(next).catch(() => { });
      return next;
    });
  }, []);

  const restTimer = restTimerState;

  const stopActiveAlarmSound = useCallback(async () => {
    const sound = activeAlarmSoundRef.current;
    activeAlarmSoundRef.current = null;
    if (!sound) {
      return;
    }
    try {
      await sound.stopAsync();
    } catch {
      // ignore
    }
    try {
      await sound.unloadAsync();
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (alarmRetryTimeoutRef.current) {
      clearTimeout(alarmRetryTimeoutRef.current);
      alarmRetryTimeoutRef.current = null;
    }
    if (alarmStopTimeoutRef.current) {
      clearTimeout(alarmStopTimeoutRef.current);
      alarmStopTimeoutRef.current = null;
    }
    void stopActiveAlarmSound();
  }, []);

  const playAlarmSound = useCallback(async (): Promise<boolean> => {
    // 동시 호출(타이머 완료 이펙트 + 재시도/AppState 리스너)로 추적되지 않는
    // 고아 루프 사운드가 생겨 무한 재생되는 것을 막는다.
    if (isCreatingAlarmRef.current) {
      return true;
    }
    isCreatingAlarmRef.current = true;
    try {
      await stopActiveAlarmSound();
      if (alarmStopTimeoutRef.current) {
        clearTimeout(alarmStopTimeoutRef.current);
        alarmStopTimeoutRef.current = null;
      }

      await Audio.setAudioModeAsync({
        allowsRecordingIOS: false,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
        interruptionModeAndroid: InterruptionModeAndroid.DuckOthers,
        shouldDuckAndroid: true,
      });

      const { sound } = await Audio.Sound.createAsync(REST_ALARM_ASSET, {
        shouldPlay: true,
        isLooping: true,
        volume: alarmVolume,
      });
      activeAlarmSoundRef.current = sound;

      const playbackMs = Math.max(1200, vibrationDurationMs);
      alarmStopTimeoutRef.current = setTimeout(() => {
        alarmStopTimeoutRef.current = null;
        void stopActiveAlarmSound();
      }, playbackMs);
      return true;
    } catch (error) {
      console.warn('[RestTimer] Failed to play alarm sound', error);
      return false;
    } finally {
      isCreatingAlarmRef.current = false;
    }
  }, [alarmVolume, stopActiveAlarmSound, vibrationDurationMs]);

  const clearPendingAlarmRetry = useCallback(() => {
    pendingAlarmDeadlineRef.current = null;
    pendingAlarmCauseRef.current = null;
    if (alarmRetryTimeoutRef.current) {
      clearTimeout(alarmRetryTimeoutRef.current);
      alarmRetryTimeoutRef.current = null;
    }
    if (alarmStopTimeoutRef.current) {
      clearTimeout(alarmStopTimeoutRef.current);
      alarmStopTimeoutRef.current = null;
    }
    void stopActiveAlarmSound();
  }, [stopActiveAlarmSound]);

  const showRestCompleteMessage = useCallback((message: string, durationMs = 4000) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    setRestCompleteMessage(message);
    timeoutRef.current = setTimeout(() => {
      setRestCompleteMessage(null);
      timeoutRef.current = null;
    }, durationMs);
  }, []);

  const queueAlarmRetry = useCallback(() => {
    if (!pendingAlarmDeadlineRef.current) {
      return;
    }
    if (alarmRetryTimeoutRef.current) {
      clearTimeout(alarmRetryTimeoutRef.current);
    }
    alarmRetryTimeoutRef.current = setTimeout(() => {
      alarmRetryTimeoutRef.current = null;
      void attemptPendingAlarmRetry();
    }, ALARM_RETRY_DELAY_MS);
  }, []);

  const attemptPendingAlarmRetry = useCallback(async () => {
    const deadline = pendingAlarmDeadlineRef.current;
    if (!deadline) {
      return;
    }
    if (Date.now() > deadline) {
      clearPendingAlarmRetry();
      return;
    }
    const played = await playAlarmSound();
    if (played) {
      clearPendingAlarmRetry();
      showRestCompleteMessage(COMPLETE_MESSAGE);
      return;
    }
    queueAlarmRetry();
  }, [clearPendingAlarmRetry, playAlarmSound, queueAlarmRetry, showRestCompleteMessage]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState !== 'active' || !pendingAlarmDeadlineRef.current) {
        return;
      }
      if (alarmRetryTimeoutRef.current) {
        clearTimeout(alarmRetryTimeoutRef.current);
        alarmRetryTimeoutRef.current = null;
      }
      // 앱으로 복귀하면 지연 없이 재시도한다.
      void attemptPendingAlarmRetry();
    });
    return () => {
      subscription.remove();
    };
  }, [attemptPendingAlarmRetry]);

  useEffect(() => {
    if (!restTimer) {
      return () => { };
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
  }, [restTimer?.exerciseId, restTimer?.setId, restTimer?.expiresAt, setRestTimer]);

  useEffect(() => {
    if (!restTimer || restTimer.secondsRemaining !== 0) {
      return;
    }
    let cancelled = false;
    (async () => {
      let skipAlarm = false;
      if (Platform.OS === 'android') {
        try {
          if (consumeExternalAlarm?.(8000)) {
            skipAlarm = true;
          } else {
            // 네이티브가 PiP에서 이미 알람을 울렸으면(lastAlarmAt이 세팅됨) 시간과 무관하게 건너뛴다.
            // 8초 창에 의존하면, Doze로 얼었던 JS 타이머가 복귀 시점(>8초 뒤)에 0에 도달해
            // 완료 이펙트가 발화하면서 알람이 중복으로 다시 울리는 문제가 생긴다.
            const lastAlarmAt = PipAndroid?.getAndClearLastAlarmAt?.();
            if (typeof lastAlarmAt === 'number') {
              skipAlarm = true;
            }
          }
        } catch {
          // ignore
        }
      }
      if (cancelled) {
        return;
      }
      if (!skipAlarm) {
        let played = true;
        if (alarmSoundEnabled) {
          played = await playAlarmSound();
        }
        const vibrationPattern = buildVibrationPattern(vibrationDurationMs);
        Vibration.vibrate(vibrationPattern);
        if (alarmSoundEnabled && !played) {
          pendingAlarmCauseRef.current =
            AppState.currentState === 'active' ? 'play_failed' : 'audio_interrupted';
          pendingAlarmDeadlineRef.current = Date.now() + ALARM_RETRY_WINDOW_MS;
          showRestCompleteMessage(RETRY_PENDING_MESSAGE, 6000);
          queueAlarmRetry();
          return;
        }
      }
    })();
    showRestCompleteMessage(COMPLETE_MESSAGE);
    setRestTimer(null);
    return () => {
      cancelled = true;
    };
  }, [
    alarmSoundEnabled,
    playAlarmSound,
    queueAlarmRetry,
    restTimer,
    setRestTimer,
    showRestCompleteMessage,
    consumeExternalAlarm,
    vibrationDurationMs,
  ]);

  const startRestTimer = useCallback((exercise: WorkoutExerciseLog, setId: string, defaultRestSeconds?: number) => {
    const exerciseRestSeconds =
      Number.isFinite(exercise.restSeconds) && (exercise.restSeconds ?? 0) > 0
        ? Math.max(1, Math.round(exercise.restSeconds as number))
        : 0;
    const fallbackRestSeconds =
      Number.isFinite(defaultRestSeconds) && (defaultRestSeconds ?? 0) > 0
        ? Math.max(1, Math.round(defaultRestSeconds as number))
        : 0;
    const resolvedRestSeconds = exerciseRestSeconds || fallbackRestSeconds;

    if (!resolvedRestSeconds || resolvedRestSeconds <= 0) {
      return;
    }
    clearPendingAlarmRetry();
    const expiresAt = Date.now() + resolvedRestSeconds * 1000;
    setRestTimer({
      exerciseId: exercise.id,
      setId,
      exerciseName: exercise.name,
      duration: resolvedRestSeconds,
      secondsRemaining: resolvedRestSeconds,
      expiresAt,
    });
  }, [clearPendingAlarmRetry]);

  const adjustRestTimer = useCallback((delta: number) => {
    setRestTimer((current) => {
      if (!current) {
        return current;
      }
      const nextRemaining = Math.max(0, current.secondsRemaining + delta);
      const now = Date.now();
      const nextExpiresAt = now + nextRemaining * 1000;
      return { ...current, secondsRemaining: nextRemaining, expiresAt: nextExpiresAt };
    });
  }, []);

  const restartRestTimer = useCallback(() => {
    clearPendingAlarmRetry();
    setRestTimer((current) => {
      if (!current) {
        return current;
      }
      const now = Date.now();
      return { ...current, secondsRemaining: current.duration, expiresAt: now + current.duration * 1000 };
    });
  }, [clearPendingAlarmRetry]);

  const skipRestTimer = useCallback(() => {
    clearPendingAlarmRetry();
    setRestTimer(null);
  }, [clearPendingAlarmRetry]);

  const dismissRestMessage = useCallback(() => {
    clearPendingAlarmRetry();
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    Vibration.cancel();
    setRestCompleteMessage(null);
  }, [clearPendingAlarmRetry]);

  useEffect(() => {
    if (restTimerState) {
      return;
    }
    let mounted = true;
    AsyncStorage.getItem(REST_TIMER_STORAGE_KEY)
      .then((stored) => {
        if (!mounted || !stored) {
          return;
        }
        try {
          const parsed = JSON.parse(stored) as RestTimerState;
          const restored = restoreTimerState(parsed);
          if (restored) {
            persistedRestTimer = restored;
            setRestTimerState(restored);
          } else {
            AsyncStorage.removeItem(REST_TIMER_STORAGE_KEY).catch(() => { });
          }
        } catch {
          AsyncStorage.removeItem(REST_TIMER_STORAGE_KEY).catch(() => { });
        }
      })
      .catch(() => { });
    return () => {
      mounted = false;
    };
  }, [restTimerState]);

  return {
    restTimer,
    restCompleteMessage,
    startRestTimer,
    adjustRestTimer,
    restartRestTimer,
    skipRestTimer,
    dismissRestMessage,
    playAlarmSound,
  };
};

export type UseRestTimerReturn = ReturnType<typeof useRestTimer>;
