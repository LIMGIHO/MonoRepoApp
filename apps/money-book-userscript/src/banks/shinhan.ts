// 신한은행 수집 오케스트레이션 (확장 content/shinhan.ts 포팅).
import { shinhanBankAdapter } from '@packages/money/adapters';
import { inTargetMonth } from '../lib/month';
import { createBanner, type Banner } from '../lib/banner';
import { getJob, setJob, clearJob, patchJob } from '../lib/job';
import { saveTransactions, type SaveResult } from '../lib/save';
import { finishCollection } from '../lib/complete';

const DATE_FR_ID = 'wfr_searchCalendar_ica_fr_input';
const DATE_TO_ID = 'wfr_searchCalendar_ica_to_input';
const RADIO_DIRECT_ID = 'wfr_searchCalendar_rad_gigan_input_4';

let banner: Banner | null = null;
let observer: MutationObserver | null = null;
let saveInFlight = false;
let savedOnce = false;
let autoFillAttempted = false;
let advancing = false;
let scheduleAutoFillPending = false;
let targetYear = 0;
let targetMonth = 0;

const EMPTY_MONTH_TIMEOUT = 12000;

const TX_HASH = '#010101100010';
const NAV_FLAG = '__mb_shinhan_nav__';

export function runShinhan(): void {
  const job = getJob();
  if (!job?.active || job.bank !== 'shinhan') return;

  if (Date.now() - job.startedAt > 30 * 60 * 1000) {
    clearJob();
    return;
  }

  targetYear = job.year;
  targetMonth = job.month;

  if (job.querySent) autoFillAttempted = true;

  setupBanner();
  startTableWatcher();
  maybeAdvance();
}

// ── 배너 ──
function setupBanner() {
  banner = createBanner({
    title: 'MoneyBook 수집 모드 (신한은행)',
    logoText: 'MB',
    logoBg: '#0046FF',
    logoColor: '#fff',
    onCancel: () => {
      clearJob();
      teardown();
      setStep('수집을 취소했습니다.');
    },
  });
  refreshStep();
}

function setStep(text: string) {
  banner?.setStep(text);
}

function isOnTransactionPage(): boolean {
  return !!document.getElementById(DATE_FR_ID);
}

function isLoggedIn(): boolean {
  const visiblePw = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="password"]'),
  ).some((el) => el.offsetParent !== null);
  if (visiblePw) return false;

  return Array.from(document.querySelectorAll<HTMLElement>('a, button, span, li')).some((el) => {
    const t = (el.textContent ?? '').trim();
    return t === '로그아웃' || /^LOG\s?OUT$/i.test(t);
  });
}

function maybeAdvance() {
  if (savedOnce || autoFillAttempted) return;

  if (isOnTransactionPage()) {
    setStep('거래내역 페이지 도달 — 날짜 자동 설정 중…');
    scheduleAutoFill();
    return;
  }

  if (isLoggedIn()) {
    if (!sessionStorage.getItem(NAV_FLAG)) {
      sessionStorage.setItem(NAV_FLAG, '1');
      setStep('로그인 완료 — 거래내역 페이지로 이동합니다…');
      if (location.hash !== TX_HASH) {
        location.hash = TX_HASH;
        window.dispatchEvent(new HashChangeEvent('hashchange'));
      } else {
        location.reload();
      }
    } else {
      setStep('거래내역(출금/입금내역) 메뉴를 직접 눌러주세요. 표가 나타나면 자동 수집됩니다.');
    }
  } else {
    setStep('로그인을 완료해주세요.');
  }
}

function refreshStep() {
  maybeAdvance();
}

// ── 날짜 자동 입력 + 조회 ──
function targetMonthRange() {
  const now = new Date();
  const y = targetYear || now.getFullYear();
  const mo = targetMonth || now.getMonth() + 1;
  const isCurrentMonth = y === now.getFullYear() && mo === now.getMonth() + 1;
  const lastDay = new Date(y, mo, 0).getDate();
  const endDay = isCurrentMonth ? now.getDate() : lastDay;
  const pad2 = (n: number) => String(n).padStart(2, '0');
  return {
    frDate: `${y}.${pad2(mo)}.01`,
    toDate: `${y}.${pad2(mo)}.${pad2(endDay)}`,
  };
}

function setInputValue(el: HTMLInputElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function findQueryButton(): HTMLElement | null {
  const byAttr = document.querySelector<HTMLElement>('[title="조회"],[aria-label="조회"]');
  if (byAttr) return byAttr;

  for (const el of document.querySelectorAll<HTMLButtonElement>('button')) {
    if ((el.textContent ?? '').trim() === '조회') return el;
  }

  for (const el of document.querySelectorAll<HTMLElement>('[class*="btn"],[class*="Btn"]')) {
    if ((el.textContent ?? '').trim() === '조회') return el;
  }

  const byId = document.querySelector<HTMLElement>(
    '[id*="Inq"],[id*="btnSearch"],[id*="inqBtn"],[id*="btnInq"]',
  );
  if (byId) return byId;

  return null;
}

function scheduleAutoFill() {
  if (scheduleAutoFillPending || autoFillAttempted) return;
  scheduleAutoFillPending = true;
  setTimeout(() => {
    scheduleAutoFillPending = false;
    void tryAutoFill();
  }, 1500);
}

let autoFillRetry = 0;

async function tryAutoFill() {
  if (autoFillAttempted) return;

  const frEl = document.getElementById(DATE_FR_ID) as HTMLInputElement | null;
  const toEl = document.getElementById(DATE_TO_ID) as HTMLInputElement | null;

  if (!frEl || !toEl) {
    if (autoFillRetry < 8) {
      autoFillRetry++;
      setTimeout(() => void tryAutoFill(), 1000);
    } else {
      setStep('날짜 필드를 찾지 못했습니다. 로그인 후 날짜를 직접 설정해주세요.');
    }
    return;
  }

  const { frDate, toDate } = targetMonthRange();

  const radioEl = document.getElementById(RADIO_DIRECT_ID) as HTMLInputElement | null;
  if (radioEl && !radioEl.checked) {
    radioEl.click();
    await new Promise<void>((r) => setTimeout(r, 300));
  }

  setInputValue(frEl, frDate);
  setInputValue(toEl, toDate);

  autoFillAttempted = true;
  patchJob({ querySent: true, querySentAt: Date.now() });

  setStep(`${frDate} ~ ${toDate} 설정 완료 — 조회 중…`);

  await new Promise<void>((r) => setTimeout(r, 500));

  const btn = findQueryButton();
  if (btn) {
    btn.click();
  } else {
    toEl.focus();
    toEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));
    toEl.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true }));
    setStep(`${frDate} ~ ${toDate} — 조회 버튼을 직접 클릭해주세요.`);
  }
}

// ── 데이터 감지/저장 ──
function startTableWatcher() {
  const tryScrape = async () => {
    if (saveInFlight || savedOnce || advancing) return;
    if (!autoFillAttempted) return;

    const parsed = shinhanBankAdapter.parse(document);
    if (parsed.length === 0) return;

    const tx = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth));
    if (tx.length === 0) return;

    const job = getJob();
    if (!job) return;

    saveInFlight = true;
    setStep(`${targetYear}년 ${targetMonth}월 ${tx.length}건 감지. 저장 중…`);
    try {
      const res = await saveTransactions(job.accessToken, 'shinhan', tx);
      if (res.type === 'SAVED') {
        await advanceMonth('saved', res);
      } else if (res.type === 'AUTH_NONE') {
        // 세션 만료(토큰 갱신까지 실패) → 폴링 타이머를 멈춰 무한 루프 방지.
        savedOnce = true;
        saveInFlight = false;
        teardown();
        setStep('세션이 만료되어 수집을 멈췄습니다. 가계부 탭에서 다시 로그인한 뒤 다시 시도해주세요.');
      } else {
        setStep(`저장 실패: ${res.message}`);
        saveInFlight = false;
      }
    } catch (e) {
      setStep(`저장 실패: ${e instanceof Error ? e.message : String(e)}`);
      saveInFlight = false;
    }
  };

  let lastUrl = location.href;
  const urlTimer = setInterval(() => {
    const url = location.href;
    if (url !== lastUrl) lastUrl = url;
    void tryScrape();
    maybeAdvance();
    void checkEmptyMonthDeadline();
  }, 1000);

  let lastAdvance = 0;
  observer = new MutationObserver(() => {
    void tryScrape();
    const now = Date.now();
    if (now - lastAdvance > 600) {
      lastAdvance = now;
      maybeAdvance();
    }
  });
  observer.observe(document.body, { childList: true, subtree: true });

  void tryScrape();
  maybeAdvance();

  (window as unknown as { __mbUrlTimer: number }).__mbUrlTimer = urlTimer as unknown as number;
}

async function advanceMonth(reason: 'saved' | 'empty', savedRes?: SaveResult) {
  if (advancing || savedOnce) return;
  advancing = true;

  const orch = getJob();
  if (!orch) {
    advancing = false;
    return;
  }

  const nextIndex = orch.monthIndex + 1;
  if (nextIndex < orch.months.length) {
    const next = orch.months[nextIndex];
    setStep(
      reason === 'empty'
        ? `⏭️ ${orch.year}년 ${orch.month}월 0건 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`
        : `✅ ${orch.year}년 ${orch.month}월 완료 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`,
    );
    setJob({
      ...orch,
      monthIndex: nextIndex,
      year: next.year,
      month: next.month,
      querySent: false,
      querySentAt: 0,
    });

    targetYear = next.year;
    targetMonth = next.month;
    savedOnce = false;
    autoFillAttempted = false;
    autoFillRetry = 0;
    scheduleAutoFillPending = false;
    scheduleAutoFill();
    setTimeout(() => {
      saveInFlight = false;
      advancing = false;
    }, 2500);
  } else {
    savedOnce = true;
    advancing = false;
    const total = savedRes?.type === 'SAVED' ? savedRes.total : 0;
    const inserted = savedRes?.type === 'SAVED' ? savedRes.inserted : 0;
    setStep(
      reason === 'empty'
        ? `✅ 완료 · 마지막 달 0건 (잠시 후 가계부로 돌아갑니다)`
        : `✅ 완료 · 총 ${total}건 · 신규 ${inserted}건 저장 (잠시 후 가계부로 돌아갑니다)`,
    );
    finishCollection(total, inserted);
  }
}

async function checkEmptyMonthDeadline() {
  if (savedOnce || saveInFlight || advancing) return;
  if (!autoFillAttempted) return;
  if (!isOnTransactionPage()) return;

  const sentAt = getJob()?.querySentAt ?? 0;
  if (!sentAt) return;
  if (Date.now() - sentAt < EMPTY_MONTH_TIMEOUT) return;

  await advanceMonth('empty');
}

function teardown() {
  observer?.disconnect();
  observer = null;
  const timer = (window as unknown as { __mbUrlTimer?: number }).__mbUrlTimer;
  if (timer) clearInterval(timer);
}
