import { describe, expect, it } from 'vitest';

import { createIdleTimer, transitionTimer } from './timerMachine';

describe('hourglass timer machine', () => {
  it('starts a round with an absolute end time', () => {
    const next = transitionTimer(createIdleTimer(180_000), {
      type: 'start',
      now: 1_000,
      runId: 'run-1',
    });

    expect(next).toEqual({
      status: 'running',
      configuredDurationMs: 180_000,
      runId: 'run-1',
      endAt: 181_000,
    });
  });

  it('pauses with the remaining duration and resumes from that duration', () => {
    const running = transitionTimer(createIdleTimer(180_000), {
      type: 'start', now: 1_000, runId: 'run-1',
    });
    const paused = transitionTimer(running, { type: 'pause', now: 61_000 });

    expect(paused).toEqual({
      status: 'paused',
      configuredDurationMs: 180_000,
      runId: 'run-1',
      remainingMs: 120_000,
    });

    expect(transitionTimer(paused, { type: 'resume', now: 70_000 })).toEqual({
      status: 'running',
      configuredDurationMs: 180_000,
      runId: 'run-1',
      endAt: 190_000,
    });
  });

  it('completes when the absolute end time is reached', () => {
    const running = transitionTimer(createIdleTimer(180_000), {
      type: 'start', now: 1_000, runId: 'run-1',
    });

    expect(transitionTimer(running, { type: 'tick', now: 181_000 })).toEqual({
      status: 'completed',
      configuredDurationMs: 180_000,
      runId: 'run-1',
    });
  });

  it('ends the active round on reset and permits a new duration', () => {
    const running = transitionTimer(createIdleTimer(180_000), {
      type: 'start', now: 1_000, runId: 'run-1',
    });
    const idle = transitionTimer(running, { type: 'reset' });

    expect(idle).toEqual({ status: 'idle', configuredDurationMs: 180_000 });
    expect(transitionTimer(idle, { type: 'changeDuration', durationMs: 120_000 })).toEqual({
      status: 'idle',
      configuredDurationMs: 120_000,
    });
  });

  it('starts a fresh round when restarted after completion', () => {
    const completed = transitionTimer(
      transitionTimer(createIdleTimer(180_000), {
        type: 'start', now: 1_000, runId: 'run-1',
      }),
      { type: 'tick', now: 181_000 },
    );

    expect(transitionTimer(completed, {
      type: 'start', now: 200_000, runId: 'run-2',
    })).toEqual({
      status: 'running',
      configuredDurationMs: 180_000,
      runId: 'run-2',
      endAt: 380_000,
    });
  });

  it('returns to duration configuration when the next round is changed after completion', () => {
    const completed = transitionTimer(
      transitionTimer(createIdleTimer(180_000), {
        type: 'start', now: 1_000, runId: 'run-1',
      }),
      { type: 'tick', now: 181_000 },
    );

    expect(transitionTimer(completed, {
      type: 'changeDuration', durationMs: 120_000,
    })).toEqual({
      status: 'idle',
      configuredDurationMs: 120_000,
    });
  });
});
