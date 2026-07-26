import { describe, expect, it, vi } from 'vitest';
import { LocalCoachModelGateway, type LocalCoachNativeModule } from './LocalCoachModelGateway';

describe('LocalCoachModelGateway', () => {
  it('네이티브 다운로드 상태를 도메인 상태로 변환한다', async () => {
    const native: LocalCoachNativeModule = {
      getState: vi.fn().mockResolvedValue({
        state: 'DOWNLOADING',
        bytesDownloaded: 100,
        bytesTotal: 200,
        bytesPerSecond: 50,
      }),
      downloadModel: vi.fn(),
      generate: vi.fn(),
      deleteModel: vi.fn(),
      subscribeDownloadProgress: () => ({ remove: vi.fn() }),
      subscribeTokens: () => ({ remove: vi.fn() }),
    };

    await expect(new LocalCoachModelGateway(native).getState()).resolves.toEqual({
      kind: 'downloading',
      bytesDownloaded: 100,
      bytesTotal: 200,
      bytesPerSecond: 50,
    });
  });
});
