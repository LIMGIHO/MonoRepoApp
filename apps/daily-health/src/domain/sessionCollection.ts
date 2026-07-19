import type { WorkoutSessionLog } from './entities/workoutLog';

export const sortSessionsByStartedAt = (sessions: WorkoutSessionLog[]): WorkoutSessionLog[] =>
  [...sessions].sort((left, right) => right.startedAt - left.startedAt);

export const upsertSessionById = (
  sessions: WorkoutSessionLog[],
  nextSession: WorkoutSessionLog
): WorkoutSessionLog[] => {
  const hasExistingSession = sessions.some((session) => session.id === nextSession.id);
  const nextSessions = hasExistingSession
    ? sessions.map((session) => (session.id === nextSession.id ? nextSession : session))
    : [...sessions, nextSession];

  return sortSessionsByStartedAt(nextSessions);
};

export const findResumableSession = (
  sessions: WorkoutSessionLog[],
  programId: string,
  dayId: string,
  date: string
): WorkoutSessionLog | undefined =>
  sortSessionsByStartedAt(sessions).find(
    (session) =>
      session.programId === programId &&
      session.dayId === dayId &&
      session.date === date &&
      session.status === 'in-progress'
  );
