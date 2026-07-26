import { describe, expect, it, vi } from 'vitest';

const addListener = vi.fn();

vi.mock('react-native', () => ({
  DeviceEventEmitter: { addListener },
  NativeModules: {},
}));

describe('LocalCoachModule', () => {
  it('네이티브 모듈이 없는 환경에서도 안전하게 실패한다', async () => {
    const { default: LocalCoach } = await import('./LocalCoachModule');

    await expect(LocalCoach.getState()).resolves.toMatchObject({ state: 'BLOCKED' });
    await expect(LocalCoach.downloadModel()).rejects.toThrow('로컬 AI 모델을 사용할 수 없습니다.');
    expect(addListener).not.toHaveBeenCalled();
  });
});
