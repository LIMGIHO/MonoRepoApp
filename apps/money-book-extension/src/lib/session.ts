// 웹앱(localhost:3000 또는 배포 도메인)에 저장된 Supabase 세션 쿠키를 읽어 JWT 추출.

export interface SupabaseSession {
  access_token: string;
  refresh_token: string;
  expires_at?: number;
  user?: { id: string; email?: string };
}

export interface SessionReadResult {
  session: SupabaseSession | null;
  debug: {
    webappUrl: string;
    expectedPrefix: string;
    strategy: string;
    cookieNames: string[];
    matchedNames: string[];
    rawLength: number;
    parseError?: string;
  };
}

/**
 * Chrome 의 cookies API 는 localhost 에서 url 쿼리가 가끔 0건을 반환한다.
 * 따라서 여러 전략을 순차 시도한다:
 *   1) url: <webappUrl>
 *   2) domain: 'localhost'
 *   3) 필터 없이 전체 → 수동 매칭
 */
export async function readWebappSessionWithDebug(): Promise<SessionReadResult> {
  const webappUrl = __WEBAPP_URL__;
  const expectedPrefix = `sb-${__SUPABASE_PROJECT_REF__}-auth-token`;
  const host = new URL(webappUrl).hostname;

  const tryQueries: Array<{
    label: string;
    run: () => Promise<chrome.cookies.Cookie[]>;
  }> = [
    { label: `url:${webappUrl}`, run: () => chrome.cookies.getAll({ url: webappUrl }) },
    { label: `domain:${host}`, run: () => chrome.cookies.getAll({ domain: host }) },
    { label: 'all', run: () => chrome.cookies.getAll({}) },
  ];

  let cookies: chrome.cookies.Cookie[] = [];
  let strategy = 'none';
  for (const q of tryQueries) {
    try {
      const got = await q.run();
      console.log(`[MoneyBook] cookies(${q.label}) →`, got.length);
      if (q.label === 'all') {
        // 'all' 은 모든 도메인을 반환하므로 host 일치만 추림
        const filtered = got.filter((c) => c.domain.includes(host));
        if (filtered.length > 0) {
          cookies = filtered;
          strategy = q.label;
          break;
        }
      } else if (got.length > 0) {
        cookies = got;
        strategy = q.label;
        break;
      }
    } catch (e) {
      console.warn(`[MoneyBook] cookie query failed (${q.label})`, e);
    }
  }

  const debug: SessionReadResult['debug'] = {
    webappUrl,
    expectedPrefix,
    strategy,
    cookieNames: cookies.map((c) => c.name),
    matchedNames: [],
    rawLength: 0,
  };

  const matched = cookies
    .filter(
      (c) => c.name === expectedPrefix || c.name.startsWith(`${expectedPrefix}.`),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
  debug.matchedNames = matched.map((c) => c.name);

  if (!matched.length) {
    console.log('[MoneyBook] session debug', debug);
    return { session: null, debug };
  }

  let raw = matched.map((c) => c.value).join('');
  debug.rawLength = raw.length;

  if (raw.startsWith('base64-')) {
    try {
      raw = atob(raw.slice(7));
    } catch (e) {
      debug.parseError = `base64 디코드 실패: ${(e as Error).message}`;
      console.log('[MoneyBook] session debug', debug);
      return { session: null, debug };
    }
  }

  try {
    const parsed = JSON.parse(raw);
    if (parsed?.access_token && parsed?.refresh_token) {
      console.log('[MoneyBook] session debug', { ...debug, ok: true });
      return { session: parsed as SupabaseSession, debug };
    }
    debug.parseError = `JSON 파싱은 됐지만 access_token/refresh_token 없음. keys=${Object.keys(parsed ?? {}).join(',')}`;
    console.log('[MoneyBook] session debug', debug);
    return { session: null, debug };
  } catch (e) {
    debug.parseError = `JSON 파싱 실패: ${(e as Error).message}. raw 시작: ${raw.slice(0, 80)}`;
    console.log('[MoneyBook] session debug', debug);
    return { session: null, debug };
  }
}

export async function readWebappSession(): Promise<SupabaseSession | null> {
  const { session } = await readWebappSessionWithDebug();
  return session;
}
