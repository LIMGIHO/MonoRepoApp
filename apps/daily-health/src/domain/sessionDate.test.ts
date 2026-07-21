import { describe, expect, it } from 'vitest';

import type { WorkoutSessionLog } from './entities/workoutLog';
import { addDaysToDateKey, shiftSessionToDate } from './sessionDate';

const DAY_MS = 24 * 60 * 60 * 1000;

const baseSession = (overrides: Partial<WorkoutSessionLog> = {}): WorkoutSessionLog => ({
  id: 'session-1',
  programId: 'program-1',
  programName: '프로그램',
  dayId: 'day-1',
  dayTitle: 'Day 1',
  date: '2026-07-20',
  startedAt: Date.UTC(2026, 6, 20, 10, 30),
  endedAt: Date.UTC(2026, 6, 20, 11, 15),
  status: 'completed',
  exerciseLogs: [],
  stats: { totalVolumeKg: 0, totalSets: 0, completedSets: 0, failedSets: 0, durationSeconds: 0 },
  ...overrides,
});

describe('addDaysToDateKey', () => {
  it('하루 앞뒤로 이동한다', () => {
    expect(addDaysToDateKey('2026-07-20', 1)).toBe('2026-07-21');
    expect(addDaysToDateKey('2026-07-20', -1)).toBe('2026-07-19');
  });

  it('달과 해 경계를 넘긴다', () => {
    expect(addDaysToDateKey('2026-07-31', 1)).toBe('2026-08-01');
    expect(addDaysToDateKey('2026-01-01', -1)).toBe('2025-12-31');
  });

  it('윤년 2월을 처리한다', () => {
    expect(addDaysToDateKey('2028-02-28', 1)).toBe('2028-02-29');
  });
});

describe('shiftSessionToDate', () => {
  it('날짜와 함께 시작·종료 시각도 같은 일수만큼 옮긴다', () => {
    const session = baseSession();
    const moved = shiftSessionToDate(session, '2026-07-22');

    expect(moved.date).toBe('2026-07-22');
    expect(moved.startedAt).toBe(session.startedAt + 2 * DAY_MS);
    expect(moved.endedAt).toBe((session.endedAt as number) + 2 * DAY_MS);
  });

  it('소요 시간을 그대로 보존한다', () => {
    const session = baseSession();
    const moved = shiftSessionToDate(session, '2026-06-01');

    expect((moved.endedAt as number) - moved.startedAt).toBe((session.endedAt as number) - session.startedAt);
  });

  it('종료 시각이 없으면 시작 시각만 옮긴다', () => {
    const session = baseSession({ endedAt: null });
    const moved = shiftSessionToDate(session, '2026-07-21');

    expect(moved.startedAt).toBe(session.startedAt + DAY_MS);
    expect(moved.endedAt).toBeNull();
  });

  it('같은 날짜면 원본을 그대로 돌려준다', () => {
    const session = baseSession();
    expect(shiftSessionToDate(session, '2026-07-20')).toBe(session);
  });

  it('잘못된 날짜면 원본을 그대로 돌려준다', () => {
    const session = baseSession();
    expect(shiftSessionToDate(session, 'not-a-date')).toBe(session);
  });
});
