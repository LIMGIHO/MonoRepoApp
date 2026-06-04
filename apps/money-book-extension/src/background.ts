import type { SupabaseClient } from '@supabase/supabase-js';
import { buildRawHash } from '@packages/money/domain';
import type { RawTransaction } from '@packages/money/domain';
import type {
  BgToContent,
  ContentRequest,
  ContentResponse,
  ContentToBg,
  ExternalRequest,
  ExternalResponse,
  MonthItem,
  OrchestrationState,
  PopupRequest,
  PopupResponse,
} from './lib/messages';
import { getSupabaseFromTokens, getSupabaseFromWebapp } from './lib/supabase';

const BANK_DISPLAY: Record<string, string> = {
  woori: '우리은행',
  shinhan: '신한은행',
  naverpay: '네이버페이',
};

// ============================================================
// 메시지 핸들러 등록
// ============================================================

// popup → background
chrome.runtime.onMessage.addListener(
  (msg: PopupRequest | ContentToBg, sender, sendResponse) => {
    (async () => {
      try {
        if (msg.type === 'AUTH_STATUS') {
          sendResponse(await handleAuthStatus());
        } else if (msg.type === 'COLLECT_CURRENT_TAB') {
          sendResponse(await handlePopupCollect());
        } else if (msg.type === 'AUTO_SAVE') {
          sendResponse(await handleAutoSave(msg.bank, msg.transactions));
        } else if (msg.type === 'COLLECTION_COMPLETE') {
          sendResponse(await handleCollectionComplete(sender.tab?.id));
        } else if ((msg as { type: string }).type === '__SHINHAN_PROBE__') {
          console.log('[MoneyBook][신한 PROBE]', JSON.stringify((msg as { data: unknown }).data, null, 2));
          sendResponse({ ok: true });
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        sendResponse({ type: 'ERROR', message } satisfies PopupResponse);
      }
    })();
    return true;
  },
);

// localhost 웹앱 → background
chrome.runtime.onMessageExternal.addListener(
  (msg: ExternalRequest, sender, sendResponse) => {
    (async () => {
      try {
        if (msg.type === 'EXT_PING') {
          sendResponse({
            type: 'EXT_PONG',
            version: chrome.runtime.getManifest().version,
          } satisfies ExternalResponse);
        } else if (msg.type === 'START_WOORI_COLLECTION') {
          sendResponse(
            await handleStartWooriCollection(
              sender.url ?? '',
              sender.tab?.id,
              msg.accessToken,
              msg.refreshToken,
              msg.months,
            ),
          );
        } else if (msg.type === 'START_SHINHAN_COLLECTION') {
          sendResponse(
            await handleStartShinhanCollection(
              sender.url ?? '',
              sender.tab?.id,
              msg.accessToken,
              msg.refreshToken,
              msg.months,
            ),
          );
        } else if (msg.type === 'START_NAVERPAY_COLLECTION') {
          sendResponse(
            await handleStartNaverPayCollection(
              sender.url ?? '',
              sender.tab?.id,
              msg.accessToken,
              msg.refreshToken,
              msg.months,
            ),
          );
        }
      } catch (e) {
        const message = e instanceof Error ? e.message : String(e);
        sendResponse({ type: 'ERROR', message } satisfies ExternalResponse);
      }
    })();
    return true;
  },
);

// ============================================================
// 핸들러 구현
// ============================================================

async function handleAuthStatus(): Promise<PopupResponse> {
  const ctx = await getSupabaseFromWebapp();
  if (!ctx) return { type: 'AUTH_NONE' };
  return { type: 'AUTH_OK', email: ctx.email };
}

async function handlePopupCollect(): Promise<PopupResponse> {
  const ctx = await getSupabaseFromWebapp();
  if (!ctx) return { type: 'AUTH_NONE' };

  const [tab] = await chrome.tabs.query({
    active: true,
    currentWindow: true,
  });
  if (!tab?.id) {
    return { type: 'ERROR', message: '활성 탭을 찾지 못했습니다.' };
  }

  const contentRes = (await chrome.tabs.sendMessage(tab.id, {
    type: 'EXTRACT',
  } satisfies ContentRequest)) as ContentResponse | undefined;

  if (!contentRes || contentRes.type === 'NOT_SUPPORTED') {
    return {
      type: 'ERROR',
      message:
        '이 페이지는 아직 지원하지 않습니다. 우리은행 거래내역 페이지에서 사용해주세요.',
    };
  }

  const result = await saveTransactions(
    ctx.client,
    contentRes.bank,
    contentRes.transactions,
  );
  if (result.type === 'AUTH_NONE') return { type: 'AUTH_NONE' };
  if (result.type === 'ERROR') return result;
  return {
    type: 'COLLECT_RESULT',
    inserted: result.inserted,
    duplicates: result.duplicates,
    total: result.total,
    bank: BANK_DISPLAY[contentRes.bank] ?? contentRes.bank,
  };
}

async function handleAutoSave(
  bank: string,
  transactions: RawTransaction[],
): Promise<BgToContent> {
  // 1순위: in-memory 캐시 (정상 경로)
  let ctx = await getSupabaseFromWebapp();

  // 2순위: SW가 슬립 후 깨어나 캐시가 날아간 경우 → storage의 토큰으로 재초기화
  if (!ctx) {
    const { orchestration } = (await chrome.storage.local.get('orchestration')) as {
      orchestration?: OrchestrationState;
    };
    if (orchestration?.accessToken && orchestration?.refreshToken) {
      try {
        ctx = await getSupabaseFromTokens(orchestration.accessToken, orchestration.refreshToken);
      } catch {
        // 재초기화도 실패하면 AUTH_NONE
      }
    }
  }

  if (!ctx) return { type: 'AUTH_NONE' };

  const result = await saveTransactions(ctx.client, bank, transactions);
  if (result.type === 'AUTH_NONE') return { type: 'AUTH_NONE' };
  if (result.type === 'ERROR')
    return { type: 'ERROR', message: result.message };
  return {
    type: 'SAVED',
    inserted: result.inserted,
    duplicates: result.duplicates,
    total: result.total,
  };
}

async function handleStartWooriCollection(
  senderUrl: string,
  returnTabId: number | undefined,
  accessToken: string,
  refreshToken: string,
  months: MonthItem[],
): Promise<ExternalResponse> {
  if (!months.length) return { type: 'ERROR', message: '수집 대상 월이 없습니다.' };

  try {
    await getSupabaseFromTokens(accessToken, refreshToken);
  } catch (e) {
    return {
      type: 'ERROR',
      message: `Supabase 세션 초기화 실패: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  const state: OrchestrationState = {
    active: true,
    bank: 'woori',
    startedAt: Date.now(),
    returnUrl: senderUrl || 'http://localhost:3000/',
    months,
    monthIndex: 0,
    year: months[0].year,
    month: months[0].month,
    accessToken,
    refreshToken,
    returnTabId,
  };
  await chrome.storage.local.set({ orchestration: state });

  const tab = await chrome.tabs.create({
    url: 'https://spib.wooribank.com/pib/Dream?withyou=PSINQ0028',
  });
  if (tab.id) {
    state.tabId = tab.id;
    await chrome.storage.local.set({ orchestration: state });
  }

  return { type: 'STARTED', tabId: tab.id ?? -1 };
}

async function handleStartShinhanCollection(
  senderUrl: string,
  returnTabId: number | undefined,
  accessToken: string,
  refreshToken: string,
  months: MonthItem[],
): Promise<ExternalResponse> {
  if (!months.length) return { type: 'ERROR', message: '수집 대상 월이 없습니다.' };

  try {
    await getSupabaseFromTokens(accessToken, refreshToken);
  } catch (e) {
    return {
      type: 'ERROR',
      message: `Supabase 세션 초기화 실패: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  const state: OrchestrationState = {
    active: true,
    bank: 'shinhan',
    startedAt: Date.now(),
    returnUrl: senderUrl || 'http://localhost:3000/',
    months,
    monthIndex: 0,
    year: months[0].year,
    month: months[0].month,
    accessToken,
    refreshToken,
    returnTabId,
  };
  await chrome.storage.local.set({ orchestration: state });

  const tab = await chrome.tabs.create({
    url: 'https://bank.shinhan.com/index.jsp#010101100010',
  });
  if (tab.id) {
    state.tabId = tab.id;
    await chrome.storage.local.set({ orchestration: state });
  }

  return { type: 'STARTED', tabId: tab.id ?? -1 };
}

async function handleStartNaverPayCollection(
  senderUrl: string,
  returnTabId: number | undefined,
  accessToken: string,
  refreshToken: string,
  months: MonthItem[],
): Promise<ExternalResponse> {
  if (!months.length) return { type: 'ERROR', message: '수집 대상 월이 없습니다.' };

  try {
    await getSupabaseFromTokens(accessToken, refreshToken);
  } catch (e) {
    return {
      type: 'ERROR',
      message: `Supabase 세션 초기화 실패: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  const state: OrchestrationState = {
    active: true,
    bank: 'naverpay',
    startedAt: Date.now(),
    returnUrl: senderUrl || 'http://localhost:3000/',
    months,
    monthIndex: 0,
    year: months[0].year,
    month: months[0].month,
    accessToken,
    refreshToken,
    returnTabId,
  };
  await chrome.storage.local.set({ orchestration: state });

  const tab = await chrome.tabs.create({
    url: 'https://pay.naver.com/paymoney/history',
  });
  if (tab.id) {
    state.tabId = tab.id;
    await chrome.storage.local.set({ orchestration: state });
  }

  return { type: 'STARTED', tabId: tab.id ?? -1 };
}

async function handleCollectionComplete(senderTabId: number | undefined): Promise<BgToContent> {
  const { orchestration } = (await chrome.storage.local.get('orchestration')) as {
    orchestration?: OrchestrationState;
  };
  await chrome.storage.local.remove('orchestration');

  // 원래 머니북 탭 리로드 + 포커스
  const returnTabId = orchestration?.returnTabId;
  if (returnTabId) {
    try {
      await chrome.tabs.reload(returnTabId);
      const tab = await chrome.tabs.update(returnTabId, { active: true });
      if (tab.windowId) {
        await chrome.windows.update(tab.windowId, { focused: true });
      }
    } catch {
      // 원래 탭이 이미 닫혔을 수도 있음 — 무시
    }
  }

  // 네이버페이 탭 닫기 (약간의 딜레이: 응답 전송 완료 보장)
  if (senderTabId) {
    setTimeout(() => {
      chrome.tabs.remove(senderTabId).catch(() => {});
    }, 800);
  }

  return { type: 'SAVED', inserted: 0, duplicates: 0, total: 0 };
}

// ============================================================
// 공유 저장 로직
// ============================================================

type SaveOutcome =
  | { type: 'OK'; inserted: number; duplicates: number; total: number }
  | { type: 'AUTH_NONE' }
  | { type: 'ERROR'; message: string };

async function saveTransactions(
  client: SupabaseClient,
  bank: string,
  transactions: RawTransaction[],
): Promise<SaveOutcome> {
  const total = transactions.length;
  if (total === 0) {
    return { type: 'OK', inserted: 0, duplicates: 0, total: 0 };
  }

  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { type: 'AUTH_NONE' };

  let accountId: string;
  try {
    accountId = await ensureAccount(client, user.id, bank);
  } catch (e) {
    return {
      type: 'ERROR',
      message: e instanceof Error ? e.message : String(e),
    };
  }

  const rows = await Promise.all(
    transactions.map(async (t) => {
      const raw_hash = await buildRawHash({
        bank,
        account: 'main',
        occurredAt: t.occurredAt,
        amount: t.amount,
        direction: t.direction,
        counterparty: t.counterparty ?? '',
      });
      return {
        user_id: user.id,
        account_id: accountId,
        occurred_at: t.occurredAt,
        amount: t.amount,
        direction: t.direction,
        counterparty: t.counterparty,
        memo: t.memo,
        balance_after: t.balanceAfter,
        branch: t.branch,
        // category 는 비워둔다(null). 화면에서 규칙/자동분류로 결정하고,
        // 사용자가 직접 바꾼 값만 transactions.category 에 저장(=수동 override).
        source: 'scrape' as const,
        raw_hash,
      };
    }),
  );

  const { data: inserted, error } = await client
    .from('transactions')
    .upsert(rows, { onConflict: 'user_id,raw_hash', ignoreDuplicates: true })
    .select('id');

  if (error) {
    return { type: 'ERROR', message: `저장 실패: ${error.message}` };
  }

  const insertedCount = inserted?.length ?? 0;
  return {
    type: 'OK',
    inserted: insertedCount,
    duplicates: total - insertedCount,
    total,
  };
}

async function ensureAccount(
  client: SupabaseClient,
  userId: string,
  bank: string,
): Promise<string> {
  const { data: existing } = await client
    .from('accounts')
    .select('id')
    .eq('user_id', userId)
    .eq('bank', bank)
    .eq('account_no_masked', 'main')
    .maybeSingle();
  if (existing?.id) return existing.id as string;

  const { data: created, error } = await client
    .from('accounts')
    .insert({
      user_id: userId,
      bank,
      account_no_masked: 'main',
      type: 'bank',
    })
    .select('id')
    .single();
  if (error || !created) throw new Error(`계좌 생성 실패: ${error?.message}`);
  return created.id as string;
}
