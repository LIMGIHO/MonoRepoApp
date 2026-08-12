import { isRunCompleted, type HourglassRun } from './history';

export type HourglassRoundStatus = 'running' | 'completed' | 'stopped';

export type HourglassRoundEntry = {
  run: HourglassRun;
  /** 그날 시작한 순서. 목록을 잘라내도 전체 기준 번호를 유지한다. */
  roundNumber: number;
  status: HourglassRoundStatus;
};

export type HourglassRoundBoard = {
  totalRounds: number;
  entries: HourglassRoundEntry[];
};

const statusOf = (run: HourglassRun): HourglassRoundStatus => {
  if (run.endedAt === null) {
    return 'running';
  }
  return isRunCompleted(run) ? 'completed' : 'stopped';
};

/**
 * 끝까지 간 라운드만 회차로 센다. 중간에 그만둔 라운드는 번호도 먹지 않고
 * 목록에도 남기지 않는다. 진행 중인 라운드는 다음 회차 번호를 미리 달고 보인다.
 */
export const buildRoundBoard = (runs: HourglassRun[], limit: number): HourglassRoundBoard => {
  const ordered = [...runs].sort((a, b) => a.startedAt - b.startedAt);
  const kept: HourglassRoundEntry[] = [];
  let completedCount = 0;

  for (const run of ordered) {
    const status = statusOf(run);
    if (status === 'stopped') {
      continue;
    }
    if (status === 'completed') {
      completedCount += 1;
    }
    kept.push({
      run,
      roundNumber: status === 'completed' ? completedCount : completedCount + 1,
      status,
    });
  }

  return {
    totalRounds: completedCount,
    entries: kept.slice(-limit).reverse(),
  };
};

export const todayBounds = (now: number): { start: number; end: number } => {
  const date = new Date(now);
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  return { start: start.getTime(), end: end.getTime() };
};
