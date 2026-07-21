import type { WorkoutSessionLog } from './entities/workoutLog';

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const toUtcDate = (dateKey: string): Date | null => {
  if (!DATE_KEY_PATTERN.test(dateKey)) {
    return null;
  }
  const [year, month, day] = dateKey.split('-').map((value) => Number.parseInt(value, 10));
  const date = new Date(Date.UTC(year, month - 1, day));
  // 2026-02-31처럼 존재하지 않는 날짜는 값이 굴러가므로 되돌려 확인한다.
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) {
    return null;
  }
  return date;
};

const toDateKey = (date: Date): string =>
  `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;

export const addDaysToDateKey = (dateKey: string, days: number): string => {
  const base = toUtcDate(dateKey);
  if (!base) {
    return dateKey;
  }
  return toDateKey(new Date(base.getTime() + days * DAY_MS));
};

/**
 * 기록한 운동을 다른 날짜로 옮긴다.
 *
 * 날짜(date)만 바꾸면 정렬에 쓰는 startedAt과 어긋나므로, 시작·종료 시각도 같은 일수만큼
 * 함께 옮긴다. 둘 다 같은 값만큼 움직이므로 소요 시간은 그대로 보존된다.
 */
export const shiftSessionToDate = (session: WorkoutSessionLog, targetDateKey: string): WorkoutSessionLog => {
  const from = toUtcDate(session.date);
  const to = toUtcDate(targetDateKey);
  if (!from || !to) {
    return session;
  }

  const deltaMs = to.getTime() - from.getTime();
  if (deltaMs === 0) {
    return session;
  }

  return {
    ...session,
    date: targetDateKey,
    startedAt: session.startedAt + deltaMs,
    endedAt: session.endedAt == null ? session.endedAt : session.endedAt + deltaMs,
  };
};
