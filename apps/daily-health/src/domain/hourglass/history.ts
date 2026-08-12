export type HourglassStartTrigger = 'button' | 'vertical_inversion' | 'face_flip';
export type HourglassEventTrigger = HourglassStartTrigger | 'system';
export type HourglassEventType =
  | 'start'
  | 'pause'
  | 'resume'
  | 'complete'
  | 'reset'
  | 'restart'
  | 'exit';

export type HourglassRun = {
  id: string;
  plannedDurationMs: number;
  startedAt: number;
  endedAt: number | null;
  activeElapsedMs: number;
  startTrigger: HourglassStartTrigger;
};

export type HourglassEvent = {
  id: string;
  runId: string;
  occurredAt: number;
  type: HourglassEventType;
  trigger: HourglassEventTrigger;
  remainingMs: number;
};

export type HourglassRunSummary = {
  roundCount: number;
  completedCount: number;
  physicalFlipCount: number;
  activeElapsedMs: number;
};

export const isRunCompleted = (run: HourglassRun): boolean =>
  run.activeElapsedMs >= run.plannedDurationMs;

export const getRunEndReason = (
  events: HourglassEvent[],
): Extract<HourglassEventType, 'reset' | 'restart' | 'exit'> | null => {
  const lastEvent = [...events].sort((a, b) => b.occurredAt - a.occurredAt)[0];

  if (lastEvent?.type === 'reset' || lastEvent?.type === 'restart' || lastEvent?.type === 'exit') {
    return lastEvent.type;
  }

  return null;
};

export const summarizeRuns = (runs: HourglassRun[]): HourglassRunSummary =>
  runs.reduce<HourglassRunSummary>(
    (summary, run) => ({
      roundCount: summary.roundCount + 1,
      completedCount: summary.completedCount + (isRunCompleted(run) ? 1 : 0),
      physicalFlipCount:
        summary.physicalFlipCount + (run.startTrigger === 'button' ? 0 : 1),
      activeElapsedMs: summary.activeElapsedMs + run.activeElapsedMs,
    }),
    {
      roundCount: 0,
      completedCount: 0,
      physicalFlipCount: 0,
      activeElapsedMs: 0,
    },
  );
