import { describe, expect, it } from 'vitest';

import {
  getRunEndReason,
  isRunCompleted,
  summarizeRuns,
  type HourglassEvent,
  type HourglassRun,
} from './history';

const run = (overrides: Partial<HourglassRun> = {}): HourglassRun => ({
  id: 'run-1',
  plannedDurationMs: 180_000,
  startedAt: 1_000,
  endedAt: 181_000,
  activeElapsedMs: 180_000,
  startTrigger: 'button',
  ...overrides,
});

const event = (overrides: Partial<HourglassEvent> = {}): HourglassEvent => ({
  id: 'event-1',
  runId: 'run-1',
  occurredAt: 1_000,
  type: 'start',
  trigger: 'button',
  remainingMs: 180_000,
  ...overrides,
});

describe('hourglass history', () => {
  it('counts a run as completed only when its active duration reaches the planned duration', () => {
    expect(isRunCompleted(run())).toBe(true);
    expect(isRunCompleted(run({ activeElapsedMs: 179_999 }))).toBe(false);
  });

  it('uses the final interruption event as the incomplete reason', () => {
    expect(getRunEndReason([
      event(),
      event({ id: 'event-2', type: 'pause', occurredAt: 61_000, remainingMs: 120_000 }),
      event({ id: 'event-3', type: 'reset', occurredAt: 70_000, remainingMs: 120_000 }),
    ])).toBe('reset');
  });

  it('aggregates completed counts, flip starts, and active durations without account ownership', () => {
    const summary = summarizeRuns([
      run(),
      run({ id: 'run-2', activeElapsedMs: 30_000, startTrigger: 'face_flip' }),
    ]);

    expect(summary).toEqual({
      roundCount: 2,
      completedCount: 1,
      physicalFlipCount: 1,
      activeElapsedMs: 210_000,
    });
  });
});
