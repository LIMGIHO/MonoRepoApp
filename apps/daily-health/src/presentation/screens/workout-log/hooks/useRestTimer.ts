import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState, type SetStateAction } from 'react';
import { Platform, Vibration } from 'react-native';
import { Audio, InterruptionModeAndroid, InterruptionModeIOS } from 'expo-av';
// @ts-ignore
import PipAndroid from 'pip-android';

import type { WorkoutExerciseLog } from '../../../../domain/entities/workoutLog';
import type { RestTimerState } from '../types';

const COMPLETE_MESSAGE = '휴식이 끝났어요! 다음 세트를 진행하세요.';
const REST_TIMER_STORAGE_KEY = 'daily-health/rest-timer-state';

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

export const useRestTimer = (alarmSoundEnabled: boolean, vibrationDurationMs: number) => {
  const [restTimerState, setRestTimerState] = useState<RestTimerState | null>(() => restorePersistedRestTimer());
  const [restCompleteMessage, setRestCompleteMessage] = useState<string | null>(null);
  const timeoutRef = useRef<NodeJS.Timeout | null>(null);

  const setRestTimer = useCallback((value: SetStateAction<RestTimerState | null>) => {
    setRestTimerState((current) => {
      const next = typeof value === 'function' ? (value as (prev: RestTimerState | null) => RestTimerState | null)(current) : value;
      persistedRestTimer = next ? { ...next } : null;
      persistRestTimerState(next).catch(() => { });
      return next;
    });
  }, []);

  const restTimer = restTimerState;

  useEffect(() => () => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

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

  const playAlarmSound = useCallback(async () => {
    try {
      // Set audio mode for playback (required for simulator/emulator)
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: false,
      });

      const { sound } = await Audio.Sound.createAsync(
        require('../../../../../assets/rest-alarm.wav'),
        { shouldPlay: true }
      );

      // 두 번 재생: 첫 번째 후 1초 쉬고 재생
      setTimeout(() => {
        sound.replayAsync().catch(() => { });
      }, 1000);

      // Unload sound after the second playback should have finished
      setTimeout(() => {
        sound.unloadAsync().catch(() => { });
      }, 3000);
    } catch (error) {
      console.warn('[RestTimer] Failed to play alarm sound', error);
    }
  }, []);

  useEffect(() => {
    if (!restTimer || restTimer.secondsRemaining !== 0) {
      return;
    }
    let cancelled = false;
    (async () => {
      let skipAlarm = false;
      if (Platform.OS === 'android') {
        try {
          const lastAlarmAt = PipAndroid?.getAndClearLastAlarmAt?.();
          if (typeof lastAlarmAt === 'number' && Date.now() - lastAlarmAt < 8000) {
            skipAlarm = true;
          }
        } catch {
          // ignore
        }
      }
      if (cancelled) {
        return;
      }
      if (!skipAlarm) {
        if (alarmSoundEnabled) {
          playAlarmSound();
        }
        const vibrationPattern = buildVibrationPattern(vibrationDurationMs);
        Vibration.vibrate(vibrationPattern);
      }
    })();
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    setRestCompleteMessage(COMPLETE_MESSAGE);
    timeoutRef.current = setTimeout(() => {
      setRestCompleteMessage(null);
      timeoutRef.current = null;
    }, 4000);
    setRestTimer(null);
    return () => {
      cancelled = true;
    };
  }, [alarmSoundEnabled, playAlarmSound, restTimer, setRestTimer, vibrationDurationMs]);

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
    setRestTimer((current) => {
      if (!current) {
        return current;
      }
      const now = Date.now();
      return { ...current, secondsRemaining: current.duration, expiresAt: now + current.duration * 1000 };
    });
  }, []);

  const skipRestTimer = useCallback(() => {
    setRestTimer(null);
  }, []);

  const dismissRestMessage = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    Vibration.cancel();
    setRestCompleteMessage(null);
  }, []);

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
