import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';

import type { ExerciseMetricType, ProgramDay, ProgramExercise, WorkoutProgram } from '../../domain/entities/program';
import type {
  WorkoutExerciseLog,
  WorkoutSessionLog,
  WorkoutSessionStats,
  WorkoutSessionStatus,
  WorkoutSetLog,
  WearableMetrics,
  PerceivedIntensity,
} from '../../domain/entities/workoutLog';
import { PRESET_IMAGE_KEYS } from '../../domain/exerciseImageKeys';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';
import { supabase } from '../../infrastructure/supabase/supabase';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { createId } from '../../utils/id';

type StartSessionOptions = {
  program: WorkoutProgram;
  day: ProgramDay;
  date?: string;
  forceNew?: boolean;
  initialStatus?: WorkoutSessionStatus;
  applyAutoProgression?: boolean;
};

type WorkoutLogContextValue = {
  sessions: WorkoutSessionLog[];
  startSession: (options: StartSessionOptions) => Promise<WorkoutSessionLog>;
  updateSession: (sessionId: string, updater: (session: WorkoutSessionLog) => WorkoutSessionLog) => Promise<void>;
  completeSession: (sessionId: string, endedAt?: number) => Promise<void>;
  resumeSession: (sessionId: string) => Promise<void>;
  abortSession: (sessionId: string) => Promise<void>;
  getSessionFor: (programId: string, dayId: string, date: string) => WorkoutSessionLog | undefined;
  clearSessions: () => void;
  deleteSessionById: (sessionId: string) => void;
  reloadSessions: () => Promise<void>;
  syncRevision: number;
};

const WorkoutLogContext = createContext<WorkoutLogContextValue | undefined>(undefined);

const formatDateKey = (date?: string): string => {
  if (date) {
    return date;
  }
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const normalizeWeight = (value?: number | null, fallback = 0): number => {
  const source = Number.isFinite(value) ? (value as number) : fallback;
  return Math.max(0, Math.round(source * 10) / 10);
};

const normalizeIncrement = (value?: number | null): number =>
  Number.isFinite(value) && (value as number) > 0 ? Math.round((value as number) * 10) / 10 : 0;

const normalizeIntIncrement = (value?: number | null): number =>
  Number.isFinite(value) && (value as number) > 0 ? Math.max(0, Math.round(value as number)) : 0;

const normalizeImageKey = (params: { key?: string | null; presetId?: string | null }): string => {
  const { key, presetId } = params;
  const cleaned = (key ?? '').replace(/_/g, '-').trim();
  if (!cleaned && presetId) {
    const mapped = PRESET_IMAGE_KEYS[presetId];
    if (mapped) {
      return mapped;
    }
  }
  if (!cleaned) {
    return 'default';
  }
  if (PRESET_IMAGE_KEYS[cleaned]) {
    return PRESET_IMAGE_KEYS[cleaned];
  }
  return cleaned;
};

const resolveSetTargets = (exercise: ProgramExercise): number[] => {
  const targets = exercise.setTargets ?? [];
  const fallback = exercise.reps ?? 8;
  return Array.from({ length: exercise.sets }).map((_, index) => {
    const value = targets[index];
    return Number.isFinite(value) && (value ?? 0) > 0 ? Math.floor(value as number) : fallback;
  });
};

const createSetLogs = (
  metricType: ExerciseMetricType,
  targets: number[],
  baseWeightKg?: number,
  perSetWeights?: number[]
): WorkoutSetLog[] => {
  return targets.map((target, index) => {
    const perSet = perSetWeights?.[index];
    const normalizedBase =
      metricType === 'weight'
        ? normalizeWeight(perSet ?? baseWeightKg, 0)
        : Number.isFinite(perSet) ? normalizeWeight(perSet as number, 0) : 0;
    return {
      id: createId('set'),
      setNumber: index + 1,
      targetReps: target,
      targetWeightKg: normalizedBase,
      actualReps: target,
      actualWeightKg: normalizedBase,
      status: 'pending',
      note: null,
    };
  });
};

const createExerciseLog = (
  exercise: ProgramExercise,
  targets: number[],
  baseWeightKg?: number,
  perSetWeights?: number[]
): WorkoutExerciseLog => {
  const metricType = exercise.metricType ?? 'weight';
  const normalizedBaseWeight = metricType === 'weight' ? normalizeWeight(baseWeightKg, exercise.weightKg ?? 0) : 0;
  return {
    id: createId('exercise-log'),
    programExerciseId: exercise.id,
    name: exercise.name,
    notes: exercise.notes ?? null,
    restSeconds: exercise.restSeconds,
    weightIncrementKg: metricType === 'weight' ? normalizeIncrement(exercise.autoIncrementKg) : null,
    repsIncrement: metricType === 'reps' ? normalizeIntIncrement(exercise.autoIncrementKg) : null,
    timeIncrementSeconds: metricType === 'time' ? normalizeIntIncrement(exercise.autoIncrementSeconds) : null,
    metricType,
    imageKey: normalizeImageKey({ key: exercise.imageKey, presetId: exercise.presetId }),
    setLogs: createSetLogs(metricType, targets, normalizedBaseWeight, perSetWeights ?? exercise.setWeights),
  };
};

const extractLastActualWeight = (exerciseLog?: WorkoutExerciseLog | null): number | null => {
  if (!exerciseLog) {
    return null;
  }
  for (let i = exerciseLog.setLogs.length - 1; i >= 0; i -= 1) {
    const candidate = exerciseLog.setLogs[i]?.actualWeightKg;
    if (Number.isFinite(candidate)) {
      return normalizeWeight(candidate as number, 0);
    }
  }
  return null;
};

const didCompleteExerciseSuccessfully = (exerciseLog: WorkoutExerciseLog): boolean =>
  exerciseLog.setLogs.length > 0 &&
  exerciseLog.setLogs.every(
    (set) => set.status === 'completed' && (set.actualReps ?? 0) >= (set.targetReps ?? 0)
  );

const computeStats = (session: WorkoutSessionLog): WorkoutSessionStats => {
  let totalVolume = 0;
  let totalSets = 0;
  let completedSets = 0;
  let failedSets = 0;

  session.exerciseLogs.forEach((exercise) => {
    exercise.setLogs.forEach((set) => {
      totalSets += 1;
      if (set.status === 'completed') {
        completedSets += 1;
        totalVolume += set.actualWeightKg * set.actualReps;
      } else if (set.status === 'failed') {
        failedSets += 1;
      }
    });
  });

  const durationSeconds =
    session.endedAt != null ? Math.max(0, Math.round((session.endedAt - session.startedAt) / 1000)) : 0;

  return {
    totalVolumeKg: Math.round(totalVolume * 10) / 10,
    totalSets,
    completedSets,
    failedSets,
    durationSeconds,
  };
};

const normalizeSession = (session: WorkoutSessionLog): WorkoutSessionLog => ({
  ...session,
  date: typeof session.date === 'string' ? session.date.slice(0, 10) : session.date,
  exerciseLogs: session.exerciseLogs.map((exercise) => ({
    ...exercise,
    restSeconds:
      Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0
        ? Math.floor(exercise.restSeconds)
        : 90,
    weightIncrementKg:
      Number.isFinite(exercise.weightIncrementKg ?? NaN) && (exercise.weightIncrementKg ?? 0) > 0
        ? Math.round((exercise.weightIncrementKg ?? 0) * 10) / 10
        : null,
    repsIncrement:
      Number.isFinite(exercise.repsIncrement ?? NaN) && (exercise.repsIncrement ?? 0) > 0
        ? Math.max(0, Math.round(exercise.repsIncrement ?? 0))
        : null,
    timeIncrementSeconds:
      Number.isFinite(exercise.timeIncrementSeconds ?? NaN) && (exercise.timeIncrementSeconds ?? 0) > 0
        ? Math.max(0, Math.round(exercise.timeIncrementSeconds ?? 0))
        : null,
    imageKey: normalizeImageKey({ key: exercise.imageKey, presetId: (exercise as any).presetId }),
    metricType: exercise.metricType ?? 'weight',
    setLogs: exercise.setLogs.map((set) => ({
      ...set,
      note: set.note ?? null,
    })),
  })),
  stats: computeStats(session),
  wearableMetrics: {
    averageHeartRate: session.wearableMetrics?.averageHeartRate ?? null,
    maxHeartRate: session.wearableMetrics?.maxHeartRate ?? null,
    calories: session.wearableMetrics?.calories ?? null,
  },
  perceivedIntensity: session.perceivedIntensity ?? null,
});

const statusPriority: Record<WorkoutSessionStatus, number> = {
  'in-progress': 0,
  aborted: 1,
  completed: 2,
};

const shouldReplaceSession = (
  existing: WorkoutSessionLog | undefined,
  candidate: WorkoutSessionLog
): boolean => {
  if (!existing) {
    return true;
  }
  const existingPriority = statusPriority[existing.status] ?? 0;
  const candidatePriority = statusPriority[candidate.status] ?? 0;
  if (candidatePriority !== existingPriority) {
    return candidatePriority > existingPriority;
  }
  return (candidate.startedAt ?? 0) > (existing.startedAt ?? 0);
};

const deduplicateSessions = (sessions: WorkoutSessionLog[]): WorkoutSessionLog[] => {
  const map = new Map<string, WorkoutSessionLog>();
  sessions.forEach((session) => {
    // STRICT UNIQUENESS: Key by date only. One session per day.
    const key = session.date;
    const existing = map.get(key);
    if (shouldReplaceSession(existing, session)) {
      map.set(key, session);
    }
  });
  return [...map.values()].sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
};

export const WorkoutLogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthContext();
  const userId = user?.id ?? 'local';
  const [sessions, setSessions] = useState<WorkoutSessionLog[]>([]);
  const [syncRevision, setSyncRevision] = useState(0);

  const reloadSessions = useCallback(async () => {
    await AppStorage.init();
    const stored = await AppStorage.getWorkoutSessions(userId);
    const normalized = stored.map(normalizeSession);
    const deduped = deduplicateSessions(normalized);
    setSessions(deduped);
    if (deduped.length !== normalized.length) {
      await AppStorage.clearWorkoutSessions(userId);
      await Promise.all(deduped.map((session) => AppStorage.saveWorkoutSession(session, userId)));
    }
  }, [userId]);

  useEffect(() => {
    reloadSessions().catch(console.error);
  }, [reloadSessions]);

  const saveSession = useCallback(async (session: WorkoutSessionLog) => {
    await AppStorage.saveWorkoutSession(session, userId).catch(console.error);
  }, [userId]);

  const upsertSession = useCallback(async (updated: WorkoutSessionLog) => {
    const normalized = normalizeSession(updated);
    setSessions((current) => {
      const exists = current.some((session) => session.id === normalized.id);
      if (exists) {
        const next = current.map((session) => (session.id === normalized.id ? normalized : session));
        return next.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
      }

      // Check for logical duplicates (SAME DATE ONLY)
      const logicalDuplicateIndex = current.findIndex(
        (session) => session.date === normalized.date
      );

      if (logicalDuplicateIndex >= 0) {
        const existing = current[logicalDuplicateIndex];
        // If existing is completed/aborted and new is in-progress, ignore the new one
        if (existing.status !== 'in-progress' && normalized.status === 'in-progress') {
          return current;
        }
        // Otherwise, replace the logical duplicate
        const next = [...current];
        next[logicalDuplicateIndex] = normalized;
        return next.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
      }

      return [normalized, ...current].sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
    });
    await saveSession(normalized);
  }, [saveSession]);

  const startSession = useCallback(
    async ({ program, day, date, forceNew, initialStatus, applyAutoProgression }: StartSessionOptions): Promise<WorkoutSessionLog> => {
      const dateKey = formatDateKey(date);
      // STRICT CHECK: Find ANY session on this date
      const existing = forceNew
        ? undefined
        : sessions.find((session) => session.date === dateKey);
      if (existing) {
        return existing;
      }
      if (forceNew) {
        console.log(`[startSession] Force new: deleting all sessions on ${dateKey}`);
        setSessions((current) => current.filter((session) => session.date !== dateKey));
        const sessionsToDelete = sessions.filter((s) => s.date === dateKey);
        sessionsToDelete.forEach((s) => AppStorage.deleteWorkoutSession(s.id, userId).catch(console.error));
      }
      const now = Date.now();
      const previousSessionsForDay = [...sessions]
        .filter(
          (session) => session.programId === program.id && session.dayId === day.id && (session.startedAt ?? 0) < now
        )
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));

      const latestAttemptSession = previousSessionsForDay[0] ?? null;
      const latestSuccessfulSession = previousSessionsForDay.find((session) => session.status === 'completed') ?? null;

      let hasFailedExerciseInLastSession = false;
      if (latestSuccessfulSession) {
        hasFailedExerciseInLastSession = latestSuccessfulSession.exerciseLogs.some(
          (log) => !didCompleteExerciseSuccessfully(log)
        );
        if (hasFailedExerciseInLastSession) {
          console.log('[startSession] Previous session had failures. Auto-progression disabled for this session.');
        }
      }

      const autoProgressionEnabled =
        (program.settings?.autoProgressionEnabled ?? true) &&
        (applyAutoProgression ?? true) &&
        !hasFailedExerciseInLastSession;

      console.log(`[startSession] Day: ${day.title}, Found ${previousSessionsForDay.length} prev sessions. SuccessFound: ${!!latestSuccessfulSession}`);
      if (latestSuccessfulSession) console.log(`[startSession] Last success date: ${latestSuccessfulSession.date}`);

      const lastAttemptMap = new Map<string, WorkoutExerciseLog>();
      if (latestAttemptSession) {
        latestAttemptSession.exerciseLogs.forEach((log) => {
          lastAttemptMap.set(log.programExerciseId, log);
        });
      }
      const lastSuccessMap = new Map<string, WorkoutExerciseLog>();
      if (latestSuccessfulSession) {
        latestSuccessfulSession.exerciseLogs.forEach((log) => {
          lastSuccessMap.set(log.programExerciseId, log);
        });
      }

      console.log(`[Progression] Global autoProgressionEnabled: ${autoProgressionEnabled} (Setting: ${program.settings?.autoProgressionEnabled}, ApplyParam: ${applyAutoProgression})`);

      const findSuccessLogForExercise = (exercise: ProgramExercise): WorkoutExerciseLog | undefined => {
        return lastSuccessMap.get(exercise.id);
      };

      const computeProgression = (exercise: ProgramExercise) => {
        const metricType = exercise.metricType ?? 'weight';
        const successfulLog = lastSuccessMap.get(exercise.id);
        const success = successfulLog && didCompleteExerciseSuccessfully(successfulLog);

        console.log(`[Progression] Exercise: ${exercise.name}, LastLogFound: ${!!successfulLog}, Success: ${success}`);

        const weightDelta =
          metricType === 'weight' && success
            ? normalizeIncrement(exercise.autoIncrementKg)
            : 0;
        const repsDelta =
          metricType === 'reps' && success
            ? Math.max(0, Math.round((exercise.autoIncrementKg ?? 0)))
            : 0;
        const timeDelta =
          metricType === 'time' && success
            ? normalizeIntIncrement(exercise.autoIncrementSeconds)
            : 0;

        if (success && (weightDelta > 0 || repsDelta > 0 || timeDelta > 0)) {
          console.log(`[Progression] -> Incremented! W:+${weightDelta}, R:+${repsDelta}, T:+${timeDelta}`);
        }

        return {
          weightDelta,
          repsDelta,
          timeDelta,
        };
      };

      const resolveTargetsForExercise = (
        exercise: ProgramExercise,
        progression: { repsDelta: number; timeDelta: number }
      ): number[] => {
        const baseTargets = resolveSetTargets(exercise);
        const metricType = exercise.metricType ?? 'weight';

        const successLog = findSuccessLogForExercise(exercise);
        const canReuse =
          successLog &&
          Array.isArray(successLog.setLogs) &&
          successLog.setLogs.length === exercise.sets;

        if (canReuse) {
          const reused = successLog.setLogs.map((set: WorkoutSetLog, idx: number) => {
            const value = Number.isFinite(set.targetReps)
              ? Math.max(1, Math.round((set.targetReps ?? 0) as number))
              : baseTargets[idx];
            return value ?? baseTargets[idx];
          });

          if (metricType === 'reps') {
            if (autoProgressionEnabled && progression.repsDelta > 0) {
              return reused.map((value) => value + progression.repsDelta);
            }
            return reused;
          }

          if (metricType === 'time') {
            if (autoProgressionEnabled && progression.timeDelta > 0) {
              return reused.map((value) => value + progression.timeDelta);
            }
            return reused;
          }

          // For weight exercises, also inherit the reps from last successful session if we 'canReuse'
          // This ensures the 12->13->14 progression scenario works as expected.
          return reused;
        }

        // Fallback for when we can't reuse (sets count mismatch etc)
        if (metricType === 'reps' && autoProgressionEnabled && progression.repsDelta > 0) {
          return baseTargets.map((value) => value + progression.repsDelta);
        }

        if (metricType === 'time' && autoProgressionEnabled && progression.timeDelta > 0) {
          const finalTargets = baseTargets.map((value) => value + progression.timeDelta);
          console.log(`[Progression] resolveTargets result for ${exercise.name} (${metricType}): ${finalTargets.join(',')}`);
          return finalTargets;
        }

        console.log(`[Progression] resolveTargets result for ${exercise.name} (${metricType}): ${baseTargets.join(',')}`);
        return baseTargets;
      };

      const canReuseSuccessLog = (exercise: ProgramExercise, log: WorkoutExerciseLog | undefined | null): boolean => {
        if (!log) return false;
        return Array.isArray(log.setLogs) && log.setLogs.length === exercise.sets;
      };

      const resolveBaseWeightFor = (
        exercise: ProgramExercise,
        baseStrategy: 'program' | 'last'
      ): number | undefined => {
        if ((exercise.metricType ?? 'weight') !== 'weight') {
          return undefined;
        }
        const fallbackWeight = normalizeWeight(exercise.weightKg ?? 0, 0);
        const successfulLog = findSuccessLogForExercise(exercise);
        const canReuse = canReuseSuccessLog(exercise, successfulLog);
        const successWeight = canReuse ? extractLastActualWeight(successfulLog) : null;

        let weight = fallbackWeight;
        if (baseStrategy === 'last' && successWeight != null) {
          weight = successWeight;
        }

        const metricType = exercise.metricType ?? 'weight';
        if (
          metricType === 'weight' &&
          autoProgressionEnabled &&
          canReuse &&
          successfulLog &&
          didCompleteExerciseSuccessfully(successfulLog)
        ) {
          const increment = normalizeIncrement(exercise.autoIncrementKg);
          if (increment > 0) {
            weight = (baseStrategy === 'last' && successWeight != null ? successWeight : fallbackWeight) + increment;
          }
        }
        return weight;
      };

      const baseStrategy: 'program' | 'last' = 'last';

      const exerciseLogs = day.exercises.map((exercise) => {
        const progression = computeProgression(exercise);
        const { weightDelta, repsDelta, timeDelta } = progression;
        const targets = resolveTargetsForExercise(exercise, progression);

        const metricType = exercise.metricType ?? 'weight';
        const successfulLog = findSuccessLogForExercise(exercise);
        const canReuse = canReuseSuccessLog(exercise, successfulLog);

        let resolvedWeights: number[] | undefined;

        if (baseStrategy === 'last' && canReuse && successfulLog) {
          // 1. 마지막 세션 기록이 있고 이를 이어받는 경우: 각 세트별 실제 수행 무게 + 증량분
          resolvedWeights = successfulLog.setLogs.map((s) =>
            normalizeWeight((s.actualWeightKg ?? 0) + (autoProgressionEnabled ? weightDelta : 0), 0)
          );
        } else {
          // 2. 프로그램 기본값 사용: 프로그램에 설정된 세트별 무게 또는 기본 무게
          resolvedWeights =
            exercise.setWeights && exercise.setWeights.length === exercise.sets
              ? exercise.setWeights.map((w) => normalizeWeight(w, 0))
              : Array.from({ length: exercise.sets }, () => normalizeWeight(exercise.weightKg ?? 0, 0));
        }

        const log = createExerciseLog(
          exercise,
          targets,
          0, // baseWeight는 resolvedWeights에 이미 포함됨
          resolvedWeights
        );

        console.log(`[Progression] Log created for ${exercise.name}: W[0]=${log.setLogs[0]?.targetWeightKg}, R[0]=${log.setLogs[0]?.targetReps}`);

        log.progression = {
          weightDelta: progression.weightDelta,
          repsDelta: progression.repsDelta,
          timeDelta: progression.timeDelta,
          applied:
            autoProgressionEnabled &&
            (progression.weightDelta > 0 || progression.repsDelta > 0 || progression.timeDelta > 0),
        };

        if (!autoProgressionEnabled) {
          // Ensure no auto increment applied when disabled (fallback safety)
          if ((exercise.metricType ?? 'weight') === 'weight' && log.setLogs.length > 0) {
            // Already handled by resolvedWeights checking autoProgressionEnabled above, 
            // but keeping this block for safety in case of reps/time.
          }
          if ((exercise.metricType ?? 'weight') === 'reps' && progression.repsDelta > 0) {
            log.setLogs = log.setLogs.map((set, idx) => {
              const baseTargets = resolveSetTargets(exercise);
              const base = baseTargets[idx] ?? set.targetReps;
              return { ...set, targetReps: base, actualReps: base };
            });
          }
          if ((exercise.metricType ?? 'weight') === 'time' && progression.timeDelta > 0) {
            log.setLogs = log.setLogs.map((set, idx) => {
              const baseTargets = resolveSetTargets(exercise);
              const base = baseTargets[idx] ?? set.targetReps;
              return { ...set, targetReps: base, actualReps: base };
            });
          }
        }
        return log;
      });
      const session: WorkoutSessionLog = {
        id: createId('session'),
        programId: program.id,
        programName: program.name,
        dayId: day.id,
        dayTitle: day.title,
        date: dateKey,
        startedAt: now,
        endedAt: initialStatus === 'completed' ? now : null,
        status: initialStatus ?? 'in-progress',
        notes: null,
        exerciseLogs,
        stats: {
          totalVolumeKg: 0,
          totalSets: exerciseLogs.reduce((sum, exercise) => sum + exercise.setLogs.length, 0),
          completedSets: 0,
          failedSets: 0,
          durationSeconds: 0,
        },
        wearableMetrics: {
          averageHeartRate: null,
          maxHeartRate: null,
          calories: null,
        },
        perceivedIntensity: null,
      };
      await upsertSession(session);
      return session;
    },
    [sessions, upsertSession]
  );

  const updateSession = useCallback(
    async (sessionId: string, updater: (session: WorkoutSessionLog) => WorkoutSessionLog) => {
      let updatedSession: WorkoutSessionLog | undefined;
      setSessions((current) => {
        const target = current.find((session) => session.id === sessionId);
        if (!target) {
          return current;
        }
        const updated = normalizeSession(updater({ ...target }));
        updatedSession = updated;
        const next = current.map((session) => (session.id === sessionId ? updated : session));
        return next.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
      });

      if (updatedSession) {
        await saveSession(updatedSession);
      }
    },
    [saveSession]
  );

  const finishSession = useCallback(
    async (sessionId: string, status: WorkoutSessionStatus, endedAt?: number) => {
      await updateSession(sessionId, (session) => ({
        ...session,
        status,
        endedAt: endedAt ?? Date.now(),
      }));
    },
    [updateSession]
  );

  const syncWorkoutLogs = useCallback(async (targetIds?: string[]) => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      if (!userId) return;

      const isPremium = await SyncService.checkPremiumStatus(userId);
      if (!isPremium) return;

      await SyncService.syncTable('workout_logs', userId, targetIds && targetIds.length > 0 ? { targetIds } : undefined);
      setSyncRevision((current) => current + 1);
    } catch (error) {
      console.error('[WorkoutLog] Failed to sync workout logs:', error);
    }
  }, []);

  const completeSession = useCallback(
    async (sessionId: string, endedAt?: number) => {
      await finishSession(sessionId, 'completed', endedAt);
      // Sync workout logs for premium users; fire-and-forget.
      syncWorkoutLogs([sessionId]);
    },
    [finishSession, syncWorkoutLogs]
  );

  const resumeSession = useCallback(
    async (sessionId: string) => {
      await updateSession(sessionId, (session) => ({
        ...session,
        status: 'in-progress',
        endedAt: null,
      }));
    },
    [updateSession]
  );

  const abortSession = useCallback(
    async (sessionId: string) => {
      await finishSession(sessionId, 'aborted');
    },
    [finishSession]
  );

  const getSessionFor = useCallback(
    (programId: string, dayId: string, date: string) =>
      sessions.find((session) => session.programId === programId && session.dayId === dayId && session.date === date),
    [sessions]
  );

  const clearSessions = useCallback(() => {
    setSessions([]);
    AppStorage.clearWorkoutSessions(userId).catch(console.error);
  }, [userId]);

  const deleteSessionById = useCallback((sessionId: string) => {
    setSessions((current) => current.filter((session) => session.id !== sessionId));
    (async () => {
      try {
        await AppStorage.deleteWorkoutSession(sessionId, userId);
        // 프리미엄 유저면 삭제도 클라우드에 전파 (fire-and-forget).
        await syncWorkoutLogs();
      } catch (error) {
        console.error('[WorkoutLog] Failed to delete/sync workout session:', error);
      }
    })();
  }, [syncWorkoutLogs, userId]);

  const value = useMemo(
    () => ({
      sessions,
      startSession,
      updateSession,
      completeSession,
      resumeSession,
      abortSession,
      getSessionFor,
      clearSessions,
      deleteSessionById,
      reloadSessions,
      syncRevision,
    }),
    [
      abortSession,
      clearSessions,
      completeSession,
      deleteSessionById,
      getSessionFor,
      reloadSessions,
      resumeSession,
      getSessionFor,
      reloadSessions,
      sessions,
      startSession,
      syncRevision,
      updateSession,
    ]
  );

  return <WorkoutLogContext.Provider value={value}>{children}</WorkoutLogContext.Provider>;
};

export const useWorkoutLogContext = (): WorkoutLogContextValue => {
  const value = useContext(WorkoutLogContext);
  if (!value) {
    throw new Error('useWorkoutLogContext must be used within WorkoutLogProvider');
  }
  return value;
};
