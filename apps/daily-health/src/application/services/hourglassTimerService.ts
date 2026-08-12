import type {
  HourglassEventType,
  HourglassEventTrigger,
  HourglassStartTrigger,
} from '../../domain/hourglass/history';
import type { HourglassHistoryRepository } from '../../domain/hourglass/repository';
import {
  createIdleTimer,
  DEFAULT_HOURGLASS_DURATION_MS,
  transitionTimer,
  type TimerState,
} from '../../domain/hourglass/timerMachine';

type IdGenerator = () => string;

export class HourglassTimerService {
  private state: TimerState = createIdleTimer(DEFAULT_HOURGLASS_DURATION_MS);

  constructor(
    private readonly repository: HourglassHistoryRepository,
    private readonly createId: IdGenerator,
  ) {}

  getState(): TimerState {
    return this.state;
  }

  async restore(now: number): Promise<TimerState> {
    const storedState = await this.repository.getTimerState();
    if (!storedState) {
      return this.state;
    }

    // 저장된 길이가 비어 있으면 뒤집기가 길이 0짜리 라운드를 만들어 곧바로 완료된다.
    this.state = storedState.configuredDurationMs > 0
      ? storedState
      : { ...storedState, configuredDurationMs: DEFAULT_HOURGLASS_DURATION_MS };
    if (this.state.status === 'running' && now >= this.state.endAt) {
      return this.tick(now);
    }

    return this.state;
  }

  async start(
    durationMs: number,
    trigger: HourglassStartTrigger,
    now: number,
  ): Promise<TimerState> {
    if (this.state.status === 'idle' && this.state.configuredDurationMs !== durationMs) {
      this.state = transitionTimer(this.state, { type: 'changeDuration', durationMs });
    }

    const runId = this.createId();
    const next = transitionTimer(this.state, { type: 'start', now, runId });
    if (next === this.state) {
      return this.state;
    }

    this.state = next;
    await this.repository.saveRun({
      id: runId,
      plannedDurationMs: this.state.configuredDurationMs,
      startedAt: now,
      endedAt: null,
      activeElapsedMs: 0,
      startTrigger: trigger,
    });
    await this.saveEvent(runId, 'start', trigger, now, this.state.configuredDurationMs);
    await this.persistActiveState();
    return this.state;
  }

  async reset(now: number): Promise<TimerState> {
    if (this.state.status === 'idle') {
      return this.state;
    }

    if (this.state.status === 'running' || this.state.status === 'paused') {
      await this.endCurrentRun('reset', 'button', now);
    }
    this.state = transitionTimer(this.state, { type: 'reset' });
    await this.persistActiveState();
    return this.state;
  }

  async changeDuration(durationMs: number): Promise<TimerState> {
    if (durationMs <= 0 || this.state.status === 'running' || this.state.status === 'paused') {
      return this.state;
    }

    const next = transitionTimer(this.state, { type: 'changeDuration', durationMs });
    if (next === this.state) {
      return this.state;
    }

    this.state = next;
    await this.persistActiveState();
    return this.state;
  }

  async pause(now: number): Promise<TimerState> {
    const next = transitionTimer(this.state, { type: 'pause', now });
    if (next === this.state) {
      return this.state;
    }

    this.state = next;
    if (this.state.status === 'paused') {
      await this.updateActiveRun(now, this.state.remainingMs);
      await this.saveEvent(this.state.runId, 'pause', 'button', now, this.state.remainingMs);
    } else if (this.state.status === 'completed') {
      // 종료 시각이 지난 뒤 눌린 일시정지다. 완료를 남기지 않으면 끝나지 않은
      // 회차로 영영 남는다.
      await this.updateActiveRun(now, 0, true);
      await this.saveEvent(this.state.runId, 'complete', 'system', now, 0);
    }
    await this.persistActiveState();
    return this.state;
  }

  async resume(now: number): Promise<TimerState> {
    const remainingMs = this.remainingMs(now);
    const next = transitionTimer(this.state, { type: 'resume', now });
    if (next === this.state) {
      return this.state;
    }

    this.state = next;
    if (this.state.status === 'running') {
      await this.saveEvent(this.state.runId, 'resume', 'button', now, remainingMs);
    }
    await this.persistActiveState();
    return this.state;
  }

  async tick(now: number): Promise<TimerState> {
    const next = transitionTimer(this.state, { type: 'tick', now });
    if (next === this.state) {
      return this.state;
    }

    this.state = next;
    if (this.state.status === 'completed') {
      await this.updateActiveRun(now, 0, true);
      await this.saveEvent(this.state.runId, 'complete', 'system', now, 0);
    }
    await this.persistActiveState();
    return this.state;
  }

  async restart(trigger: HourglassStartTrigger, now: number): Promise<TimerState> {
    if (this.state.status === 'running' || this.state.status === 'paused') {
      await this.endCurrentRun('restart', trigger, now);
      this.state = transitionTimer(this.state, { type: 'reset' });
    }

    return this.start(this.state.configuredDurationMs, trigger, now);
  }

  private async endCurrentRun(
    type: Extract<HourglassEventType, 'reset' | 'restart' | 'exit'>,
    trigger: HourglassEventTrigger,
    now: number,
  ): Promise<void> {
    if (this.state.status === 'idle') {
      return;
    }

    const runId = this.state.runId;
    const remainingMs = this.remainingMs(now);

    // 끝까지 가지 못한 회차는 기록으로 남기지 않는다. 종료 이벤트도 만들지
    // 않아야 라운드 없는 고아 이벤트가 생기지 않는다.
    if (remainingMs > 0) {
      await this.repository.deleteRun(runId);
      return;
    }

    await this.updateActiveRun(now, remainingMs, true);
    await this.saveEvent(runId, type, trigger, now, remainingMs);
  }

  private async updateActiveRun(now: number, remainingMs: number, ended = false): Promise<void> {
    if (this.state.status === 'idle') {
      return;
    }

    const run = await this.repository.getRun(this.state.runId);
    if (!run) {
      return;
    }

    await this.repository.saveRun({
      ...run,
      endedAt: ended ? now : run.endedAt,
      activeElapsedMs: Math.max(0, run.plannedDurationMs - remainingMs),
    });
  }

  private remainingMs(now: number): number {
    if (this.state.status === 'paused') {
      return this.state.remainingMs;
    }
    if (this.state.status === 'running') {
      return Math.max(0, this.state.endAt - now);
    }
    return 0;
  }

  private async saveEvent(
    runId: string,
    type: HourglassEventType,
    trigger: HourglassEventTrigger,
    occurredAt: number,
    remainingMs: number,
  ): Promise<void> {
    await this.repository.saveEvent({
      id: this.createId(),
      runId,
      occurredAt,
      type,
      trigger,
      remainingMs,
    });
  }

  private async persistActiveState(): Promise<void> {
    if (this.state.status === 'running' || this.state.status === 'paused' || this.state.status === 'idle') {
      await this.repository.saveTimerState(this.state);
      return;
    }

    await this.repository.saveTimerState(createIdleTimer(this.state.configuredDurationMs));
  }
}
