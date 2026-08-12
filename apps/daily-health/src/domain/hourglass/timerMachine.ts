export type TimerState =
  | {
      status: 'idle';
      configuredDurationMs: number;
    }
  | {
      status: 'running';
      configuredDurationMs: number;
      runId: string;
      endAt: number;
    }
  | {
      status: 'paused';
      configuredDurationMs: number;
      runId: string;
      remainingMs: number;
    }
  | {
      status: 'completed';
      configuredDurationMs: number;
      runId: string;
    };

export type TimerCommand =
  | {
      type: 'start';
      now: number;
      runId: string;
    }
  | {
      type: 'pause';
      now: number;
    }
  | {
      type: 'resume';
      now: number;
    }
  | {
      type: 'tick';
      now: number;
    }
  | {
      type: 'reset';
    }
  | {
      type: 'changeDuration';
      durationMs: number;
  };

export const DEFAULT_HOURGLASS_DURATION_MS = 180_000;

export const createIdleTimer = (configuredDurationMs: number): TimerState => ({
  status: 'idle',
  configuredDurationMs,
});

export const transitionTimer = (
  state: TimerState,
  command: TimerCommand,
): TimerState => {
  if ((state.status === 'idle' || state.status === 'completed') && command.type === 'start') {
    return {
      status: 'running',
      configuredDurationMs: state.configuredDurationMs,
      runId: command.runId,
      endAt: command.now + state.configuredDurationMs,
    };
  }

  if (state.status === 'running' && command.type === 'pause') {
    const remainingMs = Math.max(0, state.endAt - command.now);

    if (remainingMs === 0) {
      return {
        status: 'completed',
        configuredDurationMs: state.configuredDurationMs,
        runId: state.runId,
      };
    }

    return {
      status: 'paused',
      configuredDurationMs: state.configuredDurationMs,
      runId: state.runId,
      remainingMs,
    };
  }

  if (state.status === 'paused' && command.type === 'resume') {
    return {
      status: 'running',
      configuredDurationMs: state.configuredDurationMs,
      runId: state.runId,
      endAt: command.now + state.remainingMs,
    };
  }

  if (state.status === 'running' && command.type === 'tick' && command.now >= state.endAt) {
    return {
      status: 'completed',
      configuredDurationMs: state.configuredDurationMs,
      runId: state.runId,
    };
  }

  if (state.status !== 'idle' && command.type === 'reset') {
    return createIdleTimer(state.configuredDurationMs);
  }

  if ((state.status === 'idle' || state.status === 'completed') && command.type === 'changeDuration') {
    return createIdleTimer(command.durationMs);
  }

  return state;
};
