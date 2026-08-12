import { describe, expect, it, vi } from 'vitest';

import type { HourglassHistoryRepository } from '../../domain/hourglass/repository';
import { HourglassTimerService } from './hourglassTimerService';

const createRepository = (): HourglassHistoryRepository => ({
  initialize: vi.fn(),
  saveRun: vi.fn().mockResolvedValue(undefined),
  saveEvent: vi.fn().mockResolvedValue(undefined),
  getRunsBetween: vi.fn().mockResolvedValue([]),
  getRun: vi.fn(),
  getEvents: vi.fn().mockResolvedValue([]),
  deleteRun: vi.fn().mockResolvedValue(undefined),
  clear: vi.fn().mockResolvedValue(undefined),
  saveTimerState: vi.fn().mockResolvedValue(undefined),
  getTimerState: vi.fn().mockResolvedValue(null),
  clearTimerState: vi.fn().mockResolvedValue(undefined),
});

describe('HourglassTimerService', () => {
  it('uses the visible three-minute default when a physical flip arrives before storage restore', async () => {
    const repository = createRepository();
    const service = new HourglassTimerService(repository, () => 'run-1');

    await expect(service.restart('face_flip', 1_000)).resolves.toEqual({
      status: 'running', configuredDurationMs: 180_000, runId: 'run-1', endAt: 181_000,
    });
  });

  it('starts one device-local run and persists its active state', async () => {
    const repository = createRepository();
    const service = new HourglassTimerService(repository, () => 'run-1');

    const state = await service.start(180_000, 'button', 1_000);

    expect(state).toEqual({
      status: 'running',
      configuredDurationMs: 180_000,
      runId: 'run-1',
      endAt: 181_000,
    });
    expect(repository.saveRun).toHaveBeenCalledWith({
      id: 'run-1',
      plannedDurationMs: 180_000,
      startedAt: 1_000,
      endedAt: null,
      activeElapsedMs: 0,
      startTrigger: 'button',
    });
    expect(repository.saveEvent).toHaveBeenCalledWith(expect.objectContaining({
      runId: 'run-1', type: 'start', trigger: 'button', remainingMs: 180_000,
    }));
    expect(repository.saveTimerState).toHaveBeenCalledWith(state);
  });

  it('discards the unfinished run when reset returns the UI to idle', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'run-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, (() => {
      const ids = ['run-1', 'event-1', 'event-2'];
      return () => ids.shift()!;
    })());

    await service.start(180_000, 'button', 1_000);
    const state = await service.reset(61_000);

    expect(state).toEqual({ status: 'idle', configuredDurationMs: 180_000 });
    expect(repository.deleteRun).toHaveBeenCalledWith('run-1');
    expect(repository.saveTimerState).toHaveBeenLastCalledWith({
      status: 'idle', configuredDurationMs: 180_000,
    });
  });

  it('records pause, resume, and completion against the same run', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'id-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, (() => {
      let number = 0;
      return () => `id-${++number}`;
    })());

    await service.start(180_000, 'button', 1_000);
    await service.pause(61_000);
    const resumed = await service.resume(70_000);
    const completed = await service.tick(190_000);

    expect(resumed).toEqual(expect.objectContaining({ status: 'running', endAt: 190_000 }));
    expect(completed).toEqual({
      status: 'completed', configuredDurationMs: 180_000, runId: 'id-1',
    });
    expect(repository.saveEvent).toHaveBeenCalledWith(expect.objectContaining({
      runId: 'id-1', type: 'pause', remainingMs: 120_000,
    }));
    expect(repository.saveEvent).toHaveBeenCalledWith(expect.objectContaining({
      runId: 'id-1', type: 'resume', remainingMs: 120_000,
    }));
    expect(repository.saveEvent).toHaveBeenLastCalledWith(expect.objectContaining({
      runId: 'id-1', type: 'complete', remainingMs: 0,
    }));
    expect(repository.saveRun).toHaveBeenLastCalledWith(expect.objectContaining({
      id: 'id-1', endedAt: 190_000, activeElapsedMs: 180_000,
    }));
  });

  it('discards the unfinished round before it creates the next one', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'id-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, (() => {
      let number = 0;
      return () => `id-${++number}`;
    })());

    await service.start(180_000, 'button', 1_000);
    const state = await service.restart('face_flip', 61_000);

    expect(repository.deleteRun).toHaveBeenCalledWith('id-1');
    expect(state).toEqual(expect.objectContaining({
      status: 'running', configuredDurationMs: 180_000, endAt: 241_000,
    }));
  });

  it('restores an active timer and corrects an elapsed end time on app return', async () => {
    const repository = createRepository();
    vi.mocked(repository.getTimerState).mockResolvedValue({
      status: 'running', configuredDurationMs: 180_000, runId: 'run-1', endAt: 181_000,
    });
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'run-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, () => 'event-1');

    await expect(service.restore(181_000)).resolves.toEqual({
      status: 'completed', configuredDurationMs: 180_000, runId: 'run-1',
    });
    expect(repository.saveEvent).toHaveBeenCalledWith(expect.objectContaining({
      runId: 'run-1', type: 'complete', trigger: 'system',
    }));
  });

  it('does not alter a completed round when reset only returns the UI to idle', async () => {
    const repository = createRepository();
    const service = new HourglassTimerService(repository, () => 'id');
    vi.mocked(repository.getTimerState).mockResolvedValue({
      status: 'completed', configuredDurationMs: 180_000, runId: 'run-1',
    });

    await service.restore(200_000);
    await expect(service.reset(300_000)).resolves.toEqual({
      status: 'idle', configuredDurationMs: 180_000,
    });
    expect(repository.saveRun).not.toHaveBeenCalled();
    expect(repository.saveEvent).not.toHaveBeenCalled();
  });

  it('keeps a completed round intact while configuring a different next-round duration', async () => {
    const repository = createRepository();
    const service = new HourglassTimerService(repository, () => 'id');
    vi.mocked(repository.getTimerState).mockResolvedValue({
      status: 'completed', configuredDurationMs: 180_000, runId: 'run-1',
    });

    await service.restore(200_000);

    await expect(service.changeDuration(120_000)).resolves.toEqual({
      status: 'idle', configuredDurationMs: 120_000,
    });
    expect(repository.saveRun).not.toHaveBeenCalled();
    expect(repository.saveEvent).not.toHaveBeenCalled();
    expect(repository.saveTimerState).toHaveBeenCalledWith({
      status: 'idle', configuredDurationMs: 120_000,
    });
  });

  it('keeps the completed round out of active restore while retaining its next-round duration', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'run-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, () => 'id');

    await service.start(180_000, 'button', 1_000);
    await service.tick(181_000);

    expect(repository.saveTimerState).toHaveBeenLastCalledWith({
      status: 'idle', configuredDurationMs: 180_000,
    });
  });

  it('throws away a round that never finished instead of keeping it as history', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'run-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, (() => {
      let number = 0;
      return () => `id-${++number}`;
    })());

    await service.start(180_000, 'button', 1_000);
    await service.reset(61_000);

    expect(repository.deleteRun).toHaveBeenCalledWith('id-1');
    // 중단한 회차는 남기지 않으므로 종료 기록도 만들지 않는다.
    expect(repository.saveEvent).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'reset' }));
  });

  it('keeps a finished round when the next one restarts it', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'id-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 180_000, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, (() => {
      let number = 0;
      return () => `id-${++number}`;
    })());

    await service.start(180_000, 'button', 1_000);
    await service.tick(181_000);
    await service.restart('face_flip', 182_000);

    expect(repository.deleteRun).not.toHaveBeenCalled();
  });

  it('records the completion when pause lands exactly on the end time', async () => {
    const repository = createRepository();
    vi.mocked(repository.getRun).mockResolvedValue({
      id: 'id-1', plannedDurationMs: 180_000, startedAt: 1_000, endedAt: null,
      activeElapsedMs: 0, startTrigger: 'button',
    });
    const service = new HourglassTimerService(repository, (() => {
      let number = 0;
      return () => `id-${++number}`;
    })());

    await service.start(180_000, 'button', 1_000);
    const state = await service.pause(181_000);

    expect(state).toEqual({ status: 'completed', configuredDurationMs: 180_000, runId: 'id-1' });
    expect(repository.saveEvent).toHaveBeenLastCalledWith(expect.objectContaining({
      runId: 'id-1', type: 'complete', remainingMs: 0,
    }));
    expect(repository.saveRun).toHaveBeenLastCalledWith(expect.objectContaining({
      id: 'id-1', endedAt: 181_000, activeElapsedMs: 180_000,
    }));
  });

  it('falls back to the default duration when storage holds an unusable one', async () => {
    const repository = createRepository();
    vi.mocked(repository.getTimerState).mockResolvedValue({
      status: 'idle', configuredDurationMs: 0,
    });
    const service = new HourglassTimerService(repository, () => 'run-1');

    await expect(service.restore(1_000)).resolves.toEqual({
      status: 'idle', configuredDurationMs: 180_000,
    });

    // 복원값이 0으로 남으면 뒤집기가 길이 0짜리 라운드를 만들어 즉시 완료된다.
    await expect(service.restart('face_flip', 1_000)).resolves.toEqual({
      status: 'running', configuredDurationMs: 180_000, runId: 'run-1', endAt: 181_000,
    });
  });
});
