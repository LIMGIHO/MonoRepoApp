import type { SQLiteDatabase } from 'expo-sqlite';

import type { HourglassHistoryRepository } from '../../domain/hourglass/repository';
import type { HourglassEvent, HourglassRun } from '../../domain/hourglass/history';
import type { TimerState } from '../../domain/hourglass/timerMachine';

type TimerStateRow = {
  data: string;
};

const RUNS_TABLE = 'hourglass_runs';
const EVENTS_TABLE = 'hourglass_events';
const TIMER_STATE_TABLE = 'hourglass_timer_state';
const CURRENT_TIMER_STATE_ID = 'current';

export class SQLiteHourglassHistoryRepository implements HourglassHistoryRepository {
  constructor(private readonly database: SQLiteDatabase) {}

  initialize(): void {
    this.database.execSync(
      `CREATE TABLE IF NOT EXISTS ${RUNS_TABLE} (
        id TEXT PRIMARY KEY NOT NULL,
        plannedDurationMs INTEGER NOT NULL,
        startedAt INTEGER NOT NULL,
        endedAt INTEGER,
        activeElapsedMs INTEGER NOT NULL,
        startTrigger TEXT NOT NULL
      )`,
    );
    this.database.execSync(
      `CREATE TABLE IF NOT EXISTS ${EVENTS_TABLE} (
        id TEXT PRIMARY KEY NOT NULL,
        runId TEXT NOT NULL,
        occurredAt INTEGER NOT NULL,
        type TEXT NOT NULL,
        trigger TEXT NOT NULL,
        remainingMs INTEGER NOT NULL
      )`,
    );
    this.database.execSync(
      `CREATE INDEX IF NOT EXISTS idx_hourglass_events_runId_occurredAt
       ON ${EVENTS_TABLE} (runId, occurredAt)`,
    );
    this.database.execSync(
      `CREATE TABLE IF NOT EXISTS ${TIMER_STATE_TABLE} (
        id TEXT PRIMARY KEY NOT NULL,
        data TEXT NOT NULL
      )`,
    );
  }

  async saveRun(run: HourglassRun): Promise<void> {
    await this.database.runAsync(
      `INSERT OR REPLACE INTO ${RUNS_TABLE}
       (id, plannedDurationMs, startedAt, endedAt, activeElapsedMs, startTrigger)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        run.id,
        run.plannedDurationMs,
        run.startedAt,
        run.endedAt,
        run.activeElapsedMs,
        run.startTrigger,
      ],
    );
  }

  async saveEvent(event: HourglassEvent): Promise<void> {
    await this.database.runAsync(
      `INSERT OR REPLACE INTO ${EVENTS_TABLE}
       (id, runId, occurredAt, type, trigger, remainingMs)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        event.id,
        event.runId,
        event.occurredAt,
        event.type,
        event.trigger,
        event.remainingMs,
      ],
    );
  }

  async getRunsBetween(startedAt: number, endedBefore: number): Promise<HourglassRun[]> {
    return this.database.getAllAsync<HourglassRun>(
      `SELECT * FROM ${RUNS_TABLE}
       WHERE startedAt >= ? AND startedAt < ?
       ORDER BY startedAt DESC`,
      [startedAt, endedBefore],
    );
  }

  async getRun(runId: string): Promise<HourglassRun | null> {
    return this.database.getFirstAsync<HourglassRun>(
      `SELECT * FROM ${RUNS_TABLE} WHERE id = ? LIMIT 1`,
      [runId],
    );
  }

  async getEvents(runId: string): Promise<HourglassEvent[]> {
    return this.database.getAllAsync<HourglassEvent>(
      `SELECT * FROM ${EVENTS_TABLE} WHERE runId = ? ORDER BY occurredAt ASC`,
      [runId],
    );
  }

  async deleteRun(runId: string): Promise<void> {
    await this.database.runAsync(`DELETE FROM ${EVENTS_TABLE} WHERE runId = ?`, [runId]);
    await this.database.runAsync(`DELETE FROM ${RUNS_TABLE} WHERE id = ?`, [runId]);
  }

  async clear(): Promise<void> {
    await this.database.runAsync(`DELETE FROM ${EVENTS_TABLE}`);
    await this.database.runAsync(`DELETE FROM ${RUNS_TABLE}`);
    await this.clearTimerState();
  }

  async saveTimerState(state: TimerState): Promise<void> {
    await this.database.runAsync(
      `INSERT OR REPLACE INTO ${TIMER_STATE_TABLE} (id, data) VALUES (?, ?)`,
      [CURRENT_TIMER_STATE_ID, JSON.stringify(state)],
    );
  }

  async getTimerState(): Promise<TimerState | null> {
    const row = await this.database.getFirstAsync<TimerStateRow>(
      `SELECT data FROM ${TIMER_STATE_TABLE} WHERE id = ? LIMIT 1`,
      [CURRENT_TIMER_STATE_ID],
    );

    return row ? (JSON.parse(row.data) as TimerState) : null;
  }

  async clearTimerState(): Promise<void> {
    await this.database.runAsync(`DELETE FROM ${TIMER_STATE_TABLE} WHERE id = ?`, [CURRENT_TIMER_STATE_ID]);
  }
}
