export type CoachAvailability =
  | { kind: 'ready' }
  | { kind: 'unavailable'; message: string };

// This is a Tailnet-only endpoint; it contains no credential and is unreachable without Tailscale.
export const TAILSCALE_COACH_API_BASE_URL = 'https://macbookpro.tailb42dcb.ts.net:8443';

type CoachPlanResponse = {
  content?: unknown;
};

const unavailableMessage =
  '맥북 AI 코치에 연결할 수 없습니다. MacBook이 켜져 있고 Tailscale이 연결되어 있는지 확인해주세요.';
const STATUS_TIMEOUT_MS = 8_000;
const PLAN_TIMEOUT_MS = 120_000;

const fetchWithTimeout = async (url: string, init: RequestInit, timeoutMs: number): Promise<Response> => {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
};

export class TailscaleCoachGateway {
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
  }

  async getAvailability(): Promise<CoachAvailability> {
    try {
      const response = await fetchWithTimeout(`${this.baseUrl}/v1/health-coach/status`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      }, STATUS_TIMEOUT_MS);
      const payload = await response.json() as { status?: unknown };
      if (!response.ok || payload.status !== 'ok') {
        return { kind: 'unavailable', message: unavailableMessage };
      }
      return { kind: 'ready' };
    } catch {
      return { kind: 'unavailable', message: unavailableMessage };
    }
  }

  async generate(prompt: string): Promise<string> {
    let response: Response;
    try {
      response = await fetchWithTimeout(`${this.baseUrl}/v1/health-coach/plan`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt }),
      }, PLAN_TIMEOUT_MS);
    } catch {
      throw new Error(unavailableMessage);
    }

    if (!response.ok) {
      throw new Error('맥북 AI 코치가 응답하지 않습니다. 잠시 후 다시 시도해주세요.');
    }

    const payload = await response.json() as CoachPlanResponse;
    if (typeof payload.content !== 'string' || !payload.content.trim()) {
      throw new Error('맥북 AI 코치의 응답 형식이 올바르지 않습니다.');
    }
    return payload.content.trim();
  }
}
