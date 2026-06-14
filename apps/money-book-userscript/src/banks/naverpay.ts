// 네이버페이 머니 거래내역 수집 (확장 content/naver-pay.ts 포팅).
// 차이점: 확장은 window.fetch 인터셉트(백업)를 썼지만, 유저스크립트 샌드박스에서는
// 페이지 realm 의 fetch 를 가로챌 수 없으므로 직접 fetch(동일 출처) 주기 재시도로 대체.
import { parseNaverPayResponse, extractNaverPayItems } from '@packages/money/adapters';
import type { RawTransaction } from '@packages/money/domain';
import { createBanner, type Banner } from '../lib/banner';
import { getJob, setJob, clearJob } from '../lib/job';
import { saveTransactions, type SaveResult } from '../lib/save';
import { finishCollection } from '../lib/complete';

let banner: Banner | null = null;
let saveInFlight = false;
let savedOnce = false;
let retryTimer: number | null = null;

export function runNaverPay(): void {
  const job = getJob();
  if (!job?.active || job.bank !== 'naverpay') return;

  if (Date.now() - job.startedAt > 30 * 60 * 1000) {
    clearJob();
    return;
  }

  setupBanner();

  // 페이지 안정화 후 직접 API 호출 (이미 로그인된 경우 빠르게 시도)
  const kick = (delay: number) => setTimeout(() => void tryDirectFetch(), delay);
  if (document.readyState === 'complete') {
    kick(500);
    kick(2500);
  } else {
    window.addEventListener('load', () => {
      kick(500);
      kick(2500);
    });
  }

  // 로그인이 늦어질 수 있으므로 수집될 때까지 주기 재시도 (인터셉트 대체)
  retryTimer = window.setInterval(() => {
    if (savedOnce) {
      if (retryTimer) clearInterval(retryTimer);
      retryTimer = null;
      return;
    }
    if (!saveInFlight) void tryDirectFetch();
  }, 3000);
}

async function tryDirectFetch() {
  if (saveInFlight || savedOnce) return;
  const state = getJob();
  if (!state) return;

  const { year, month } = state;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  const now = new Date();
  const isCurrentMonth = year === now.getFullYear() && month === now.getMonth() + 1;
  const lastDay = new Date(year, month, 0).getDate();
  const endDay = isCurrentMonth ? now.getDate() : lastDay;

  const minPaydttm = `${year}${pad2(month)}01000000`;
  const maxPaydttm = `${year}${pad2(month)}${pad2(endDay)}235959`;

  setStep(`${year}년 ${month}월 내역 조회 중…`);

  try {
    const allItems: unknown[] = [];
    let page = 0;
    const pagingSize = 100;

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
        setStep(
          res.status === 401 || res.status === 403
            ? '네이버에 로그인해주세요. 로그인 후 자동으로 수집됩니다.'
            : `API 오류: ${res.status} ${res.statusText}`,
        );
        return;
      }

      const json = (await res.json()) as unknown;
      const items = extractNaverPayItems(json);

      if (items.length === 0) break;
      allItems.push(...items);
      if (items.length < pagingSize) break;
      page++;
    }

    if (allItems.length === 0) {
      setStep(`${year}년 ${month}월 조회 결과 0건 — 다음 달로…`);
      saveInFlight = true;
      await advanceMonth();
      return;
    }

    const transactions = parseNaverPayResponse(allItems);
    if (transactions.length === 0) {
      const firstItem = allItems[0] as Record<string, unknown>;
      const keys = Object.keys(firstItem).join(', ');
      setStep(`⚠️ 파싱 실패 (${allItems.length}건 발견 → 0건 변환) · 키: ${keys}`);
      return;
    }

    await doSave(transactions);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes('Failed to fetch') || msg.includes('Network')) {
      setStep('네이버에 로그인해주세요. 로그인 후 자동으로 수집됩니다.');
    } else {
      setStep(`조회 실패: ${msg}`);
    }
  }
}

// 세션 만료(AUTH_NONE)는 종료 상태로 처리한다. 토큰 갱신까지 실패한 뒤에도
// 재시도 타이머가 계속 돌면 무한 루프가 되므로, 타이머를 멈추고 안내만 남긴다.
function stopExpired() {
  savedOnce = true;
  saveInFlight = false;
  if (retryTimer) {
    clearInterval(retryTimer);
    retryTimer = null;
  }
  setStep('세션이 만료되어 수집을 멈췄습니다. 가계부 탭에서 다시 로그인한 뒤 다시 시도해주세요.');
}

async function doSave(transactions: RawTransaction[]) {
  if (saveInFlight || savedOnce) return;
  if (transactions.length === 0) {
    setStep('⚠️ 파싱된 거래 없음 — 창을 유지합니다.');
    return;
  }
  const job = getJob();
  if (!job) return;

  saveInFlight = true;
  setStep(`내역 ${transactions.length}건 발견. 저장 중…`);

  try {
    const res = await saveTransactions(job.accessToken, 'naverpay', transactions);
    if (res.type === 'SAVED') {
      await advanceMonth(res);
    } else if (res.type === 'AUTH_NONE') {
      stopExpired();
    } else {
      setStep(`저장 실패: ${res.message}`);
      saveInFlight = false;
    }
  } catch (e) {
    setStep(`저장 실패: ${e instanceof Error ? e.message : String(e)}`);
    saveInFlight = false;
  }
}

async function advanceMonth(savedRes?: SaveResult) {
  const orch = getJob();
  const nextIndex = (orch?.monthIndex ?? 0) + 1;

  if (orch && nextIndex < orch.months.length) {
    const next = orch.months[nextIndex];
    setStep(
      savedRes
        ? `✅ ${orch.year}년 ${orch.month}월 완료 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`
        : `⏭️ ${orch.year}년 ${orch.month}월 0건 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`,
    );
    setJob({ ...orch, monthIndex: nextIndex, year: next.year, month: next.month });

    savedOnce = false;
    setTimeout(() => {
      saveInFlight = false;
      void tryDirectFetch();
    }, 800);
  } else {
    savedOnce = true;
    if (retryTimer) {
      clearInterval(retryTimer);
      retryTimer = null;
    }
    const total = savedRes?.type === 'SAVED' ? savedRes.total : 0;
    const inserted = savedRes?.type === 'SAVED' ? savedRes.inserted : 0;
    setStep(
      savedRes
        ? `✅ 완료 · 총 ${total}건 · 신규 ${inserted}건 저장 — 가계부로 돌아갑니다…`
        : `✅ 완료 · 마지막 달 0건 — 가계부로 돌아갑니다…`,
    );
    finishCollection(total, inserted);
  }
}

// ── 배너 ──
function setupBanner() {
  banner = createBanner({
    title: 'MoneyBook 수집 모드 (네이버페이)',
    logoText: 'NP',
    logoBg: '#03C75A',
    logoColor: '#fff',
    onCancel: () => {
      clearJob();
      if (retryTimer) {
        clearInterval(retryTimer);
        retryTimer = null;
      }
      banner?.remove();
      banner = null;
    },
  });
}

function setStep(text: string) {
  banner?.setStep(text);
  console.log('[MoneyBook][NaverPay]', text);
}
