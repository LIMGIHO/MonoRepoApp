// Supabase 저장 — 확장의 background.ts(saveTransactions/ensureAccount)를 REST 로 대체.
// 은행 페이지의 CSP(connect-src)가 supabase.co 호출을 막으므로, 페이지 fetch 대신
// GM_xmlhttpRequest 로 호출한다(@connect 로 CSP 우회).
// 사용자 access_token 을 Bearer 로 전달 → PostgREST 가 해당 사용자로 RLS 적용,
// set_default_ledger_id 트리거가 ledger_id 를 채운다(확장과 동일).

import { buildRawHash } from '@packages/money/domain';
import type { RawTransaction } from '@packages/money/domain';
import { getJob, patchJob } from './job';

const SUPABASE_URL = __SUPABASE_URL__;
const ANON = __SUPABASE_PUBLISHABLE_KEY__;

export type SaveResult =
  | { type: 'SAVED'; inserted: number; duplicates: number; total: number }
  | { type: 'AUTH_NONE' }
  | { type: 'ERROR'; message: string };

interface GmResult {
  status: number;
  json: unknown;
  text: string;
}

function gmFetch(opts: {
  method: GMXHRDetails['method'];
  url: string;
  accessToken: string;
  body?: unknown;
  prefer?: string;
}): Promise<GmResult> {
  return new Promise((resolve, reject) => {
    const headers: Record<string, string> = {
      apikey: ANON,
      Authorization: `Bearer ${opts.accessToken}`,
    };
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
    if (opts.prefer) headers['Prefer'] = opts.prefer;

    GM_xmlhttpRequest({
      method: opts.method,
      url: opts.url,
      headers,
      data: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      timeout: 30000,
      onload: (res) => {
        let json: unknown = null;
        try {
          json = res.responseText ? JSON.parse(res.responseText) : null;
        } catch {
          json = null;
        }
        resolve({ status: res.status, json, text: res.responseText });
      },
      onerror: (e) => reject(new Error(`네트워크 오류: ${e?.error ?? 'unknown'}`)),
      ontimeout: () => reject(new Error('요청 시간 초과')),
    });
  });
}

async function getUserId(accessToken: string): Promise<string | null> {
  const r = await gmFetch({
    method: 'GET',
    url: `${SUPABASE_URL}/auth/v1/user`,
    accessToken,
  });
  if (r.status !== 200 || !r.json || typeof r.json !== 'object') return null;
  const id = (r.json as { id?: string }).id;
  return id ?? null;
}

async function ensureAccount(accessToken: string, userId: string, bank: string): Promise<string> {
  const q =
    `${SUPABASE_URL}/rest/v1/accounts?select=id` +
    `&user_id=eq.${encodeURIComponent(userId)}` +
    `&bank=eq.${encodeURIComponent(bank)}` +
    `&account_no_masked=eq.main`;
  const got = await gmFetch({ method: 'GET', url: q, accessToken });
  if (got.status === 200 && Array.isArray(got.json) && got.json[0]?.id) {
    return got.json[0].id as string;
  }

  const ins = await gmFetch({
    method: 'POST',
    url: `${SUPABASE_URL}/rest/v1/accounts`,
    accessToken,
    prefer: 'return=representation',
    body: [{ user_id: userId, bank, account_no_masked: 'main', type: 'bank' }],
  });
  if ((ins.status === 201 || ins.status === 200) && Array.isArray(ins.json) && ins.json[0]?.id) {
    return ins.json[0].id as string;
  }
  throw new Error(`계좌 생성 실패: ${ins.status} ${ins.text.slice(0, 200)}`);
}

// access_token 만료 시 refresh_token 으로 새 토큰을 발급받는다.
// Supabase GoTrue: POST /auth/v1/token?grant_type=refresh_token (apikey 헤더 + body.refresh_token)
// refresh_token 은 회전(rotating)하므로 새로 받은 두 값을 모두 Job 에 저장해야 한다.
async function refreshAccessToken(
  refreshToken: string,
): Promise<{ accessToken: string; refreshToken: string } | null> {
  let r: GmResult;
  try {
    r = await gmFetch({
      method: 'POST',
      url: `${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`,
      accessToken: ANON,
      body: { refresh_token: refreshToken },
    });
  } catch {
    return null;
  }
  if (r.status !== 200 || !r.json || typeof r.json !== 'object') return null;
  const j = r.json as { access_token?: string; refresh_token?: string };
  if (!j.access_token || !j.refresh_token) return null;
  return { accessToken: j.access_token, refreshToken: j.refresh_token };
}

export async function saveTransactions(
  accessToken: string,
  bank: string,
  transactions: RawTransaction[],
): Promise<SaveResult> {
  if (transactions.length === 0) return { type: 'SAVED', inserted: 0, duplicates: 0, total: 0 };

  // 1차 시도 → AUTH_NONE 이면 refresh_token 으로 토큰 갱신 후 1회만 재시도.
  let result = await attemptSave(accessToken, bank, transactions);
  if (result.type === 'AUTH_NONE') {
    const rt = getJob()?.refreshToken;
    if (rt) {
      const refreshed = await refreshAccessToken(rt);
      if (refreshed) {
        patchJob({ accessToken: refreshed.accessToken, refreshToken: refreshed.refreshToken });
        result = await attemptSave(refreshed.accessToken, bank, transactions);
      }
    }
  }
  return result;
}

async function attemptSave(
  accessToken: string,
  bank: string,
  transactions: RawTransaction[],
): Promise<SaveResult> {
  const total = transactions.length;

  const userId = await getUserId(accessToken);
  if (!userId) return { type: 'AUTH_NONE' };

  let accountId: string;
  try {
    accountId = await ensureAccount(accessToken, userId, bank);
  } catch (e) {
    return { type: 'ERROR', message: e instanceof Error ? e.message : String(e) };
  }

  const rows = await Promise.all(
    transactions.map(async (t) => ({
      user_id: userId,
      account_id: accountId,
      occurred_at: t.occurredAt,
      amount: t.amount,
      direction: t.direction,
      counterparty: t.counterparty,
      memo: t.memo,
      balance_after: t.balanceAfter,
      branch: t.branch,
      // category 는 null — 화면에서 규칙/자동분류로 결정(확장과 동일).
      source: 'scrape' as const,
      raw_hash: await buildRawHash({
        bank,
        account: 'main',
        occurredAt: t.occurredAt,
        amount: t.amount,
        direction: t.direction,
        counterparty: t.counterparty ?? '',
      }),
    })),
  );

  let res: GmResult;
  try {
    res = await gmFetch({
      method: 'POST',
      url: `${SUPABASE_URL}/rest/v1/transactions?on_conflict=user_id,raw_hash`,
      accessToken,
      prefer: 'resolution=ignore-duplicates,return=representation',
      body: rows,
    });
  } catch (e) {
    return { type: 'ERROR', message: e instanceof Error ? e.message : String(e) };
  }

  if (res.status === 401 || res.status === 403) return { type: 'AUTH_NONE' };
  if (res.status >= 400) {
    return { type: 'ERROR', message: `저장 실패: ${res.status} ${res.text.slice(0, 200)}` };
  }

  const insertedCount = Array.isArray(res.json) ? res.json.length : 0;
  return { type: 'SAVED', inserted: insertedCount, duplicates: total - insertedCount, total };
}
