import { afterEach, describe, expect, it, vi } from 'vitest';
import { TailscaleCoachGateway } from './TailscaleCoachGateway';

describe('TailscaleCoachGateway', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('Tailscale 서버 상태가 정상이면 코치를 사용할 수 있다고 판단한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ status: 'ok' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(new TailscaleCoachGateway('https://macbook.example.ts.net').getAvailability()).resolves.toEqual({
      kind: 'ready',
    });
    expect(fetchMock).toHaveBeenCalledWith(
      'https://macbook.example.ts.net/v1/health-coach/status',
      expect.objectContaining({ method: 'GET' }),
    );
  });

  it('프롬프트를 운동 코치 API로 전달하고 JSON 응답 원문을 반환한다', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ content: '{"type":"question","question":"목표 반복 횟수를 알려주세요."}' }),
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await new TailscaleCoachGateway('https://macbook.example.ts.net').generate('JSON만 반환해');

    expect(result).toBe('{"type":"question","question":"목표 반복 횟수를 알려주세요."}');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://macbook.example.ts.net/v1/health-coach/plan',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: 'JSON만 반환해' }),
      }),
    );
  });
});
