import { describe, expect, it, vi } from 'vitest';
import type { SQLiteDatabase } from 'expo-sqlite';

import { SQLiteHourglassHistoryRepository } from './hourglassHistoryRepository';

const createDatabase = () => {
  const execSync = vi.fn();
  const runAsync = vi.fn().mockResolvedValue(undefined);
  const getAllAsync = vi.fn().mockResolvedValue([]);
  const getFirstAsync = vi.fn().mockResolvedValue(null);

  return {
    database: { execSync, runAsync, getAllAsync, getFirstAsync } as unknown as SQLiteDatabase,
    execSync,
    runAsync,
  };
};

describe('SQLiteHourglassHistoryRepository', () => {
  it('creates device-local run, event and active timer tables', () => {
    const { database, execSync } = createDatabase();
    const repository = new SQLiteHourglassHistoryRepository(database);

    repository.initialize();

    expect(execSync).toHaveBeenCalledWith(expect.stringContaining('hourglass_runs'));
    expect(execSync).toHaveBeenCalledWith(expect.stringContaining('hourglass_events'));
    expect(execSync).toHaveBeenCalledWith(expect.stringContaining('hourglass_timer_state'));
  });

  it('stores a run without user or session ownership fields', async () => {
    const { database, runAsync } = createDatabase();
    const repository = new SQLiteHourglassHistoryRepository(database);

    await repository.saveRun({
      id: 'run-1',
      plannedDurationMs: 180_000,
      startedAt: 1_000,
      endedAt: null,
      activeElapsedMs: 0,
      startTrigger: 'button',
    });

    expect(runAsync).toHaveBeenCalledWith(
      expect.not.stringContaining('userId'),
      ['run-1', 180_000, 1_000, null, 0, 'button'],
    );
  });
});
