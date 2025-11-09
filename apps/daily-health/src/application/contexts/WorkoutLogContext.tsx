import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { ProgramDay, ProgramExercise, WorkoutProgram } from '../../domain/entities/program';
import type {
  WorkoutExerciseLog,
  WorkoutSessionLog,
  WorkoutSessionStats,
  WorkoutSessionStatus,
  WorkoutSetLog,
  WearableMetrics,
  PerceivedIntensity,
} from '../../domain/entities/workoutLog';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { createId } from '../../utils/id';

type StartSessionOptions = {
  program: WorkoutProgram;
  day: ProgramDay;
  date?: string;
  forceNew?: boolean;
};

type WorkoutLogContextValue = {
  sessions: WorkoutSessionLog[];
  startSession: (options: StartSessionOptions) => Promise<WorkoutSessionLog>;
  updateSession: (sessionId: string, updater: (session: WorkoutSessionLog) => WorkoutSessionLog) => void;
  completeSession: (sessionId: string) => void;
  abortSession: (sessionId: string) => void;
  getSessionFor: (programId: string, dayId: string, date: string) => WorkoutSessionLog | undefined;
};

const WorkoutLogContext = createContext<WorkoutLogContextValue | undefined>(undefined);

const formatDateKey = (date?: string): string => {
  if (date) {
    return date;
  }
  const now = new Date();
  return now.toISOString().slice(0, 10);
};

const createSetLogs = (exercise: ProgramExercise): WorkoutSetLog[] =>
  Array.from({ length: exercise.sets }).map((_, index) => ({
    id: createId('set'),
    setNumber: index + 1,
    targetReps: exercise.setTargets?.[index] ?? exercise.reps,
    targetWeightKg: exercise.weightKg,
    actualReps: exercise.setTargets?.[index] ?? exercise.reps,
    actualWeightKg: exercise.weightKg,
    status: 'pending',
    note: null,
  }));

const createExerciseLog = (exercise: ProgramExercise): WorkoutExerciseLog => ({
  id: createId('exercise-log'),
  programExerciseId: exercise.id,
  name: exercise.name,
  notes: exercise.notes ?? null,
  restSeconds: exercise.restSeconds,
  setLogs: createSetLogs(exercise),
});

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
  exerciseLogs: session.exerciseLogs.map((exercise) => ({
    ...exercise,
    restSeconds:
      Number.isFinite(exercise.restSeconds) && exercise.restSeconds >= 0
        ? Math.floor(exercise.restSeconds)
        : 90,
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

export const WorkoutLogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [sessions, setSessions] = useState<WorkoutSessionLog[]>([]);

  useEffect(() => {
    AppStorage.init();
    AppStorage.getWorkoutSessions()
      .then((stored) => setSessions(stored.map(normalizeSession)))
      .catch(console.error);
  }, []);

  const saveSession = useCallback((session: WorkoutSessionLog) => {
    AppStorage.saveWorkoutSession(session).catch(console.error);
  }, []);

  const upsertSession = useCallback((updated: WorkoutSessionLog) => {
    const normalized = normalizeSession(updated);
    setSessions((current) => {
      const exists = current.some((session) => session.id === normalized.id);
      const next = exists
        ? current.map((session) => (session.id === normalized.id ? normalized : session))
        : [normalized, ...current];
      return next.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
    });
    saveSession(normalized);
  }, [saveSession]);

  const startSession = useCallback(
    async ({ program, day, date, forceNew }: StartSessionOptions): Promise<WorkoutSessionLog> => {
      const dateKey = formatDateKey(date);
      const existing = forceNew
        ? undefined
        : sessions.find((session) => session.programId === program.id && session.dayId === day.id && session.date === dateKey);
      if (existing) {
        return existing;
      }
      const now = Date.now();
      const exerciseLogs = day.exercises.map(createExerciseLog);
      const session: WorkoutSessionLog = {
        id: createId('session'),
        programId: program.id,
        programName: program.name,
        dayId: day.id,
        dayTitle: day.title,
        date: dateKey,
        startedAt: now,
        endedAt: null,
        status: 'in-progress',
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
      upsertSession(session);
      return session;
    },
    [sessions, upsertSession]
  );

  const updateSession = useCallback(
    (sessionId: string, updater: (session: WorkoutSessionLog) => WorkoutSessionLog) => {
      setSessions((current) => {
        const target = current.find((session) => session.id === sessionId);
        if (!target) {
          return current;
        }
        const updated = normalizeSession(updater({ ...target }));
        saveSession(updated);
        const next = current.map((session) => (session.id === sessionId ? updated : session));
        return next.sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0));
      });
    },
    [saveSession]
  );

  const finishSession = useCallback(
    (sessionId: string, status: WorkoutSessionStatus) => {
      updateSession(sessionId, (session) => ({
        ...session,
        status,
        endedAt: Date.now(),
      }));
    },
    [updateSession]
  );

  const completeSession = useCallback(
    (sessionId: string) => {
      finishSession(sessionId, 'completed');
    },
    [finishSession]
  );

  const abortSession = useCallback(
    (sessionId: string) => {
      finishSession(sessionId, 'aborted');
    },
    [finishSession]
  );

  const getSessionFor = useCallback(
    (programId: string, dayId: string, date: string) =>
      sessions.find((session) => session.programId === programId && session.dayId === dayId && session.date === date),
    [sessions]
  );

  const value = useMemo(
    () => ({
      sessions,
      startSession,
      updateSession,
      completeSession,
      abortSession,
      getSessionFor,
    }),
    [abortSession, completeSession, getSessionFor, sessions, startSession, updateSession]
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
