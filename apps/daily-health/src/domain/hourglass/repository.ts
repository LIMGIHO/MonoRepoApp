import type { HourglassEvent, HourglassRun } from './history';
import type { TimerState } from './timerMachine';

export type HourglassHistoryRepository = {
  initialize(): void;
  saveRun(run: HourglassRun): Promise<void>;
  saveEvent(event: HourglassEvent): Promise<void>;
  getRunsBetween(startedAt: number, endedBefore: number): Promise<HourglassRun[]>;
  getRun(runId: string): Promise<HourglassRun | null>;
  getEvents(runId: string): Promise<HourglassEvent[]>;
  deleteRun(runId: string): Promise<void>;
  clear(): Promise<void>;
  saveTimerState(state: TimerState): Promise<void>;
  getTimerState(): Promise<TimerState | null>;
  clearTimerState(): Promise<void>;
};
