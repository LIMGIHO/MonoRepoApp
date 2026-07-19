import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { WorkoutSessionLog } from '../../domain/entities/workoutLog';

const database = vi.hoisted(() => ({
  execSync: vi.fn(),
  getAllAsync: vi.fn().mockResolvedValue([]),
  getFirstAsync: vi.fn().mockResolvedValue(null),
  runAsync: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseSync: vi.fn(() => database),
}));

import { AppStorage } from './appStorage';

const createSession = (id: string): WorkoutSessionLog => ({
  id,
  programId: 'program-1',
  programName: '테스트 프로그램',
  dayId: 'day-1',
  dayTitle: 'Day 1',
  date: '2026-07-19',
  startedAt: 100,
  status: 'completed',
  exerciseLogs: [],
  stats: {
    totalVolumeKg: 0,
    totalSets: 0,
    completedSets: 0,
    failedSets: 0,
    durationSeconds: 0,
  },
});

describe('AppStorage workout session persistence', () => {
  beforeEach(() => {
    database.execSync.mockClear();
    database.getAllAsync.mockClear();
    database.getFirstAsync.mockClear();
    database.runAsync.mockClear();
  });

  it('does not delete a different session when saving the same date', async () => {
    await AppStorage.saveWorkoutSession(createSession('session-a'), 'user-1');
    await AppStorage.saveWorkoutSession(createSession('session-b'), 'user-1');

    const queries = database.runAsync.mock.calls.map(([query]) => String(query));

    expect(queries.some((query) => query.includes('DELETE FROM workout_logs'))).toBe(false);
  });

  it('does not collapse same-date sessions received from sync', async () => {
    database.getAllAsync.mockResolvedValueOnce([
      {
        id: 'session-a',
        logDate: '2026-07-19',
        status: 'completed',
        updatedAt: 100,
        data: JSON.stringify(createSession('session-a')),
      },
      {
        id: 'session-b',
        logDate: '2026-07-19',
        status: 'completed',
        updatedAt: 200,
        data: JSON.stringify(createSession('session-b')),
      },
    ]);

    await AppStorage.upsertFromSync(
      'workout_logs',
      [
        {
          id: 'session-a',
          programId: 'program-1',
          dayId: 'day-1',
          logDate: '2026-07-19',
          status: 'completed',
          data: createSession('session-a'),
          updatedAt: 100,
          deletedAt: null,
        },
        {
          id: 'session-b',
          programId: 'program-1',
          dayId: 'day-1',
          logDate: '2026-07-19',
          status: 'completed',
          data: createSession('session-b'),
          updatedAt: 200,
          deletedAt: null,
        },
      ],
      'user-1'
    );

    const queries = database.runAsync.mock.calls.map(([query]) => String(query));

    expect(queries.filter((query) => query.includes('INSERT OR REPLACE INTO workout_logs'))).toHaveLength(2);
    expect(queries.some((query) => query.includes('DELETE FROM workout_logs'))).toBe(false);
  });
});
