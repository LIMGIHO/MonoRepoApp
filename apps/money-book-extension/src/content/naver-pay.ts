'use strict';

import { parseNaverPayResponse, extractNaverPayItems } from '@packages/money/adapters';
import type { RawTransaction } from '@packages/money/domain';
import type {
  BgToContent,
  ContentToBg,
  OrchestrationState,
} from '../lib/messages';

// ============================================================
// 네이버페이 머니 거래내역 수집 content script
// matches: https://pay.naver.com/*
//
// 전략:
//   1. orchestration 상태 확인 (naverpay 모드인지)
//   2. 배너 표시
//   3. 페이지 로드 후 /paymoney/api/history/paymoneyList 에
//      직접 fetch → 해당 월 전체 내역 수집 (페이지네이션 포함)
//   4. 실패 시 백업: 페이지 자체가 보내는 fetch를 인터셉트
// ============================================================

let banner: HTMLElement | null = null;
let saveInFlight = false;
let savedOnce = false;

(async function bootstrap() {
  const { orchestration } = (await chrome.storage.local.get(
    'orchestration',
  )) as { orchestration?: OrchestrationState };

  if (!orchestration?.active || orchestration.bank !== 'naverpay') return;

  // 30분 만료
  if (Date.now() - orchestration.startedAt > 30 * 60 * 1000) {
    await chrome.storage.local.remove('orchestration');
    return;
  }

  setupBanner(orchestration);

  // 페이지 자체 fetch를 인터셉트 (사용자가 날짜 변경할 때도 잡힘)
  interceptFetch(orchestration);

  // 페이지 안정화 후 직접 API 호출 (이미 로그인된 경우 빠르게 시도)
  const scheduleDirectFetch = (delayMs: number) => {
    setTimeout(() => void tryDirectFetch(orchestration), delayMs);
  };

  if (document.readyState === 'complete') {
    // 이미 로드 완료 → 즉시 + 2초 후 재시도(SPA 렌더 완료 대기)
    scheduleDirectFetch(500);
    scheduleDirectFetch(2500);
  } else {
    window.addEventListener('load', () => {
      scheduleDirectFetch(500);
      scheduleDirectFetch(2500);
    });
  }
})();

// ============================================================
// 직접 API 호출 (정확한 날짜 범위로 전체 수집)
// ============================================================

async function tryDirectFetch(state: OrchestrationState) {
  if (saveInFlight || savedOnce) return;

  const { year, month } = state;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const isCurrentMonth =
    year === now.getFullYear() && month === now.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const endDay = isCurrentMonth ? now.getDate() : lastDay;

  const minPaydttm = `${year}${pad2(month)}01000000`;
  const maxPaydttm = `${year}${pad2(month)}${pad2(endDay)}235959`;

  setStep(`${year}년 ${month}월 내역 조회 중…`);
  console.log('[MoneyBook][NaverPay] fetch 시작', { minPaydttm, maxPaydttm });

  try {
    const allItems: unknown[] = [];
    let page = 0;
    const pagingSize = 100;

    // 페이지네이션 전체 수집
    while (true) {
      const res = await fetch('/paymoney/api/history/paymoneyList', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          minPaydttm,
          maxPaydttm,
          pagingSize,
          page,
          sort: 'desc',
          isRpTrFg: false,
        }),
      });

      if (!res.ok) {
        // 로그인 안 된 경우 등
        setStep(
          res.status === 401 || res.status === 403
            ? '네이버에 로그인해주세요. 로그인 후 자동으로 수집됩니다.'
            : `API 오류: ${res.status} ${res.statusText}`,
        );
        return;
      }

      const json = (await res.json()) as unknown;

      // 응답 구조 분석 + 배너에 표시
      if (page === 0 && json && typeof json === 'object') {
        const topKeys = Object.keys(json as object);
        const keyInfo = topKeys.map((k) => {
          const v = (json as Record<string, unknown>)[k];
          if (Array.isArray(v)) return `${k}[${(v as unknown[]).length}]`;
          if (v && typeof v === 'object') {
            const sub = Object.keys(v as object).map((sk) => {
              const sv = (v as Record<string, unknown>)[sk];
              return Array.isArray(sv) ? `${sk}[${(sv as unknown[]).length}]` : sk;
            }).join(',');
            return `${k}{${sub}}`;
          }
          return `${k}=${JSON.stringify(v)}`;
        }).join(' | ');
        setStep(`응답구조: ${keyInfo}`);
        console.log('[MoneyBook][NaverPay] 응답구조:', keyInfo);
      }

      const items = extractNaverPayItems(json);
      console.log('[MoneyBook][NaverPay] 아이템', items.length, '건 (page', page, ')');

      if (items.length === 0) {
        // 비어있으면 raw JSON 앞부분 배너에 표시
        if (page === 0) setStep(`파싱 0건 — raw: ${JSON.stringify(json).slice(0, 300)}`);
        break;
      }
      allItems.push(...items);
      if (items.length < pagingSize) break;
      page++;
    }

    if (allItems.length === 0) {
      // 빈 달이라도 멈추지 말고 다음 달로 전진 (예전엔 여기서 멈춰 이후 달이 누락됐다)
      setStep(`${year}년 ${month}월 조회 결과 0건 — 다음 달로…`);
      saveInFlight = true;
      await advanceMonth();
      return;
    }

    const transactions = parseNaverPayResponse(allItems);
    console.log('[MoneyBook][NaverPay] 파싱된 거래', transactions.length, '건');

    if (transactions.length === 0) {
      // 파싱 실패 — 탭 닫지 않고 첫 아이템 구조를 배너에 표시
      const firstItem = allItems[0] as Record<string, unknown>;
      const keys = Object.keys(firstItem).join(', ');
      const sample = Object.entries(firstItem)
        .slice(0, 6)
        .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
        .join(' | ');
      setStep(`⚠️ 파싱 실패 (${allItems.length}건 발견 → 0건 변환)\n키: ${keys}\n값: ${sample}`);
      console.log('[MoneyBook][NaverPay] 첫 아이템 전체:', JSON.stringify(firstItem, null, 2));
      return;
    }

    await doSave(state, transactions);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error('[MoneyBook][NaverPay] 직접 fetch 실패', e);

    if (msg.includes('Failed to fetch') || msg.includes('Network')) {
      setStep('네이버에 로그인해주세요. 로그인 후 자동으로 수집됩니다.');
    } else {
      setStep(`조회 실패: ${msg}`);
    }
  }
}

// ============================================================
// 페이지가 보내는 paymoneyList fetch 인터셉트 (백업)
// ============================================================

function interceptFetch(state: OrchestrationState) {
  const origFetch = window.fetch.bind(window);

  window.fetch = async function (...args: Parameters<typeof fetch>) {
    const resp = await origFetch(...args);

    const url =
      typeof args[0] === 'string'
        ? args[0]
        : args[0] instanceof URL
          ? args[0].href
          : (args[0] as Request)?.url ?? '';

    if (
      url.includes('/paymoney/api/history/paymoneyList') &&
      !savedOnce &&
      !saveInFlight
    ) {
      try {
        const clone = resp.clone();
        const json = (await clone.json()) as unknown;
        const items = extractNaverPayItems(json);
        console.log('[MoneyBook][NaverPay] 인터셉트 아이템:', items.length, '건');

        if (items.length > 0) {
          // 첫 아이템 구조를 배너에 표시 (필드명 확인용)
          const firstItem = items[0] as Record<string, unknown>;
          const fieldInfo = Object.entries(firstItem)
            .map(([k, v]) => `${k}=${JSON.stringify(v)}`)
            .join(' | ');
          setStep(`[인터셉트 ${items.length}건] 첫필드: ${fieldInfo}`.slice(0, 400));
          console.log('[MoneyBook][NaverPay] 첫 아이템:', JSON.stringify(firstItem, null, 2));

          const transactions = parseNaverPayResponse(items);
          console.log('[MoneyBook][NaverPay] 파싱 결과:', transactions.length, '건');

          if (transactions.length === 0) {
            // 0건 파싱 실패 — 탭 닫지 않고 배너에 원본 구조 유지
            setStep(`⚠️ 파싱 실패(${items.length}건 발견 → 0건 변환) | 첫 아이템 키: ${Object.keys(firstItem).join(', ')}`);
            return resp;
          }
          void doSave(state, transactions);
        } else {
          // 아이템 자체를 못 찾은 경우 — 전체 JSON 구조 표시
          const topKeys = json && typeof json === 'object' ? Object.keys(json as object).join(', ') : String(json);
          setStep(`⚠️ 리스트 미발견 | 최상위 키: ${topKeys}`);
          console.log('[MoneyBook][NaverPay] 원본 JSON:', JSON.stringify(json).slice(0, 500));
        }
      } catch (e) {
        console.warn('[MoneyBook][NaverPay] 인터셉트 파싱 실패', e);
        setStep(`⚠️ 파싱 에러: ${e instanceof Error ? e.message : String(e)}`);
      }
    }

    return resp;
  };
}

// ============================================================
// Supabase 저장 (background SERVICE WORKER 경유)
// ============================================================

async function doSave(state: OrchestrationState, transactions: RawTransaction[]) {
  if (saveInFlight || savedOnce) return;
  // 0건이면 절대 저장·탭닫기 하지 않음
  if (transactions.length === 0) {
    setStep('⚠️ 파싱된 거래 없음 — 창을 유지합니다. 배너의 키 정보를 확인해주세요.');
    return;
  }
  saveInFlight = true;

  setStep(`내역 ${transactions.length}건 발견. 저장 중…`);

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'AUTO_SAVE',
      bank: 'naverpay',
      transactions,
    } satisfies ContentToBg)) as BgToContent;

    if (res.type === 'SAVED') {
      await advanceMonth(res);
    } else if (res.type === 'AUTH_NONE') {
      setStep('웹앱 로그인 세션이 만료되었습니다. 다시 로그인해주세요.');
      saveInFlight = false;
    } else if (res.type === 'ERROR') {
      setStep(`저장 실패: ${res.message}`);
      saveInFlight = false;
    }
  } catch (e) {
    setStep(`저장 실패: ${e instanceof Error ? e.message : String(e)}`);
    saveInFlight = false;
  }
}

/**
 * 현재 달 처리를 끝내고 다음 달로 넘어가거나(없으면) 수집을 마무리한다.
 * 저장 성공 경로와 빈 달(0건) 경로가 같은 전진 로직을 공유한다.
 * savedRes 없으면 빈 달로 간주.
 */
async function advanceMonth(savedRes?: BgToContent) {
  const { orchestration: orch } = (await chrome.storage.local.get('orchestration')) as {
    orchestration?: OrchestrationState;
  };
  const nextIndex = (orch?.monthIndex ?? 0) + 1;

  if (orch && nextIndex < orch.months.length) {
    const next = orch.months[nextIndex];
    setStep(
      savedRes
        ? `✅ ${orch.year}년 ${orch.month}월 완료 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`
        : `⏭️ ${orch.year}년 ${orch.month}월 0건 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`,
    );
    const updatedOrch: OrchestrationState = {
      ...orch,
      monthIndex: nextIndex,
      year: next.year,
      month: next.month,
    };
    await chrome.storage.local.set({ orchestration: updatedOrch });

    // 플래그 리셋 후 다음 달 fetch — saveInFlight=true 유지하다가 fetch 직전에 해제
    savedOnce = false;
    setTimeout(async () => {
      saveInFlight = false;
      await tryDirectFetch(updatedOrch);
    }, 800);
  } else {
    savedOnce = true;
    const total = savedRes?.type === 'SAVED' ? savedRes.total : 0;
    const inserted = savedRes?.type === 'SAVED' ? savedRes.inserted : 0;
    setStep(
      savedRes
        ? `✅ 완료 · 총 ${total}건 · 신규 ${inserted}건 저장 — 가계부 탭으로 돌아갑니다…`
        : `✅ 완료 · 마지막 달 0건 — 가계부 탭으로 돌아갑니다…`,
    );
    // 원래 머니북 탭 포커스 + 이 탭 닫기 (background 가 처리)
    setTimeout(async () => {
      await chrome.runtime.sendMessage({ type: 'COLLECTION_COMPLETE' } satisfies ContentToBg);
    }, 1200);
  }
}

// ============================================================
// 배너 UI
// ============================================================

function setupBanner(state: OrchestrationState) {
  banner = document.createElement('div');
  banner.id = '__mb_banner__';
  banner.innerHTML = `
    <div class="mb-row">
      <div class="mb-logo" style="background:#03C75A;color:#fff">NP</div>
      <div class="mb-text">
        <strong>MoneyBook 수집 모드 (네이버페이)</strong>
        <span id="__mb_step__">초기화 중…</span>
      </div>
      <button id="__mb_cancel__" class="mb-cancel" title="중단">취소</button>
    </div>
  `;
  Object.assign(banner.style, {
    position: 'fixed',
    top: '0',
    left: '0',
    right: '0',
    zIndex: '2147483647',
    background: '#111',
    color: '#fff',
    padding: '10px 16px',
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", Pretendard, sans-serif',
    fontSize: '13px',
    lineHeight: '1.4',
    boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
  } satisfies Partial<CSSStyleDeclaration>);

  const style = document.createElement('style');
  style.textContent = `
    #__mb_banner__ .mb-row { display:flex; align-items:center; gap:12px; max-width:1200px; margin:0 auto; }
    #__mb_banner__ .mb-logo { width:28px; height:28px; border-radius:6px; font-weight:700; display:grid; place-items:center; font-size:10px; flex-shrink:0; }
    #__mb_banner__ .mb-text { flex:1; display:flex; flex-direction:column; gap:2px; }
    #__mb_banner__ .mb-text strong { font-weight:600; }
    #__mb_banner__ .mb-text span { opacity:.8; font-size:12px; }
    #__mb_banner__ .mb-cancel { background:transparent; color:#fff; border:1px solid rgba(255,255,255,.3); padding:4px 10px; border-radius:6px; font-size:12px; cursor:pointer; }
    #__mb_banner__ .mb-cancel:hover { background:rgba(255,255,255,.1); }
  `;
  document.head.appendChild(style);
  document.documentElement.appendChild(banner);

  document.getElementById('__mb_cancel__')?.addEventListener('click', async () => {
    await chrome.storage.local.remove('orchestration');
    banner?.remove();
    banner = null;
  });

  void state;
}

function setStep(text: string) {
  const el = document.getElementById('__mb_step__');
  if (el) el.textContent = text;
  console.log('[MoneyBook][NaverPay]', text);
}
