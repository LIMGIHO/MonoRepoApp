import { describe, expect, it } from 'vitest';

import type { WorkoutSessionLog } from './entities/workoutLog';
import { findResumableSession, upsertSessionById } from './sessionCollection';

const createSession = (
  id: string,
  status: WorkoutSessionLog['status'],
  startedAt: number
): WorkoutSessionLog => ({
  id,
  programId: 'program-1',
  programName: '테스트 프로그램',
  dayId: 'day-1',
  dayTitle: 'Day 1',
  date: '2026-07-19',
  startedAt,
  status,
  exerciseLogs: [],
  stats: {
    totalVolumeKg: 0,
    totalSets: 0,
    completedSets: 0,
    failedSets: 0,
    durationSeconds: 0,
  },
});

describe('session collection', () => {
  it('keeps completed sessions with different ids on the same date', () => {
    const result = upsertSessionById(
      [createSession('completed-a', 'completed', 100)],
      createSession('completed-b', 'completed', 200)
    );

    expect(result.map((session) => session.id)).toEqual(['completed-b', 'completed-a']);
  });

  it('replaces only the session with the same id', () => {
    const result = upsertSessionById(
      [createSession('session-a', 'in-progress', 100)],
      createSession('session-a', 'completed', 200)
    );

    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ id: 'session-a', status: 'completed' });
  });

  it('returns only an in-progress session for the matching program, day, and date', () => {
    const result = findResumableSession(
      [
        createSession('completed', 'completed', 300),
        createSession('in-progress', 'in-progress', 200),
      ],
      'program-1',
      'day-1',
      '2026-07-19'
    );

    expect(result?.id).toBe('in-progress');
  });
});
