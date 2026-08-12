import { describe, expect, it } from 'vitest';

import type { HourglassRun } from './history';
import { buildRoundBoard, todayBounds } from './recentRuns';

const run = (overrides: Partial<HourglassRun> & { id: string; startedAt: number }): HourglassRun => ({
  plannedDurationMs: 180_000,
  endedAt: null,
  activeElapsedMs: 0,
  startTrigger: 'button',
  ...overrides,
});

describe('buildRoundBoard', () => {
  it('numbers rounds by start order but lists the newest first', () => {
    const board = buildRoundBoard([
      run({ id: 'b', startedAt: 2_000, endedAt: 3_000, activeElapsedMs: 180_000 }),
      run({ id: 'a', startedAt: 1_000, endedAt: 2_000, activeElapsedMs: 180_000 }),
      run({ id: 'c', startedAt: 3_000, endedAt: 4_000, activeElapsedMs: 180_000 }),
    ], 5);

    expect(board.totalRounds).toBe(3);
    expect(board.entries.map((entry) => [entry.roundNumber, entry.run.id]))
      .toEqual([[3, 'c'], [2, 'b'], [1, 'a']]);
  });

  it('keeps the overall round number when it trims to the newest few', () => {
    const runs = Array.from({ length: 7 }, (_, index) => run({
      id: `run-${index}`,
      startedAt: 1_000 * (index + 1),
      endedAt: 1_000 * (index + 2),
      activeElapsedMs: 180_000,
    }));

    const board = buildRoundBoard(runs, 5);

    expect(board.totalRounds).toBe(7);
    expect(board.entries).toHaveLength(5);
    expect(board.entries.map((entry) => entry.roundNumber)).toEqual([7, 6, 5, 4, 3]);
  });

  it('drops an abandoned round instead of listing it', () => {
    const board = buildRoundBoard([
      run({ id: 'running', startedAt: 3_000 }),
      run({ id: 'done', startedAt: 2_000, endedAt: 2_500, activeElapsedMs: 180_000 }),
      run({ id: 'stopped', startedAt: 1_000, endedAt: 1_500, activeElapsedMs: 12_000 }),
    ], 5);

    expect(board.entries.map((entry) => [entry.run.id, entry.status])).toEqual([
      ['running', 'running'],
      ['done', 'completed'],
    ]);
  });

  it('does not let an abandoned round consume a round number', () => {
    // 1회차 완료 → 중단 → 다시 시작. 중단이 번호를 먹으면 3회차가 되어버린다.
    const board = buildRoundBoard([
      run({ id: 'first', startedAt: 1_000, endedAt: 2_000, activeElapsedMs: 180_000 }),
      run({ id: 'gave-up', startedAt: 3_000, endedAt: 3_500, activeElapsedMs: 9_000 }),
      run({ id: 'retry', startedAt: 4_000 }),
    ], 5);

    expect(board.totalRounds).toBe(1);
    expect(board.entries.map((entry) => [entry.roundNumber, entry.run.id])).toEqual([
      [2, 'retry'],
      [1, 'first'],
    ]);
  });

  it('counts only finished rounds in the day total', () => {
    const board = buildRoundBoard([
      run({ id: 'a', startedAt: 1_000, endedAt: 2_000, activeElapsedMs: 180_000 }),
      run({ id: 'b', startedAt: 3_000, endedAt: 3_500, activeElapsedMs: 5_000 }),
      run({ id: 'c', startedAt: 4_000, endedAt: 5_000, activeElapsedMs: 180_000 }),
    ], 5);

    expect(board.totalRounds).toBe(2);
    expect(board.entries.map((entry) => entry.roundNumber)).toEqual([2, 1]);
  });

  it('reports an empty day without inventing a round', () => {
    expect(buildRoundBoard([], 5)).toEqual({ totalRounds: 0, entries: [] });
  });
});

describe('todayBounds', () => {
  it('spans local midnight to the next midnight', () => {
    const noon = new Date(2026, 7, 9, 12, 34, 56).getTime();
    const { start, end } = todayBounds(noon);

    expect(new Date(start).getHours()).toBe(0);
    expect(new Date(start).getDate()).toBe(9);
    expect(new Date(end).getDate()).toBe(10);
    expect(end - start).toBeGreaterThan(0);
  });
});
