import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cached: SupabaseClient | null = null;
let cachedAccessToken: string | null = null;

function getOrCreateClient(): SupabaseClient {
  if (!cached) {
    cached = createClient(__SUPABASE_URL__, __SUPABASE_PUBLISHABLE_KEY__, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return cached;
}

/**
 * 웹앱에서 전달받은 토큰으로 Supabase 클라이언트를 반환한다.
 * 쿠키 읽기 불필요 — 웹 페이지가 메시지에 직접 토큰을 담아 보낸다.
 */
export async function getSupabaseFromTokens(
  accessToken: string,
  refreshToken: string,
): Promise<{ client: SupabaseClient; email: string | null }> {
  const client = getOrCreateClient();

  if (cachedAccessToken !== accessToken) {
    await client.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
    cachedAccessToken = accessToken;
  }

  const { data: { user } } = await client.auth.getUser();
  return { client, email: user?.email ?? null };
}

/**
 * @deprecated 쿠키 기반 세션 읽기 → getSupabaseFromTokens 로 교체.
 * popup 흐름(AUTH_STATUS, COLLECT_CURRENT_TAB)에서는 이미 저장된 토큰을 재사용.
 */
export async function getSupabaseFromWebapp(): Promise<{
  client: SupabaseClient;
  email: string | null;
} | null> {
  const client = getOrCreateClient();
  if (!cachedAccessToken) return null;
  const { data: { user } } = await client.auth.getUser();
  if (!user) return null;
  return { client, email: user?.email ?? null };
}
