import type { HourglassHistoryRepository } from '../../domain/hourglass/repository';
import type { HourglassEvent, HourglassRun } from '../../domain/hourglass/history';
import type { TimerState } from '../../domain/hourglass/timerMachine';
import { AppStorage } from './appStorage';

export const appStorageHourglassRepository: HourglassHistoryRepository = {
  initialize: () => AppStorage.init(),
  saveRun: (run: HourglassRun) => AppStorage.saveHourglassRun(run),
  saveEvent: (event: HourglassEvent) => AppStorage.saveHourglassEvent(event),
  getRunsBetween: (startedAt: number, endedBefore: number) =>
    AppStorage.getHourglassRunsBetween(startedAt, endedBefore),
  getRun: (runId: string) => AppStorage.getHourglassRun(runId),
  getEvents: (runId: string) => AppStorage.getHourglassEvents(runId),
  deleteRun: (runId: string) => AppStorage.deleteHourglassRun(runId),
  clear: () => AppStorage.clearHourglassHistory(),
  saveTimerState: (state: TimerState) => AppStorage.saveHourglassTimerState(state),
  getTimerState: () => AppStorage.getHourglassTimerState(),
  clearTimerState: () => AppStorage.clearHourglassTimerState(),
};
