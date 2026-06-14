// 우리은행 수집 오케스트레이션 (확장 content/woori.ts 포팅).
import { wooriBankAdapter } from '@packages/money/adapters';
import { inTargetMonth } from '../lib/month';
import { createBanner, type Banner } from '../lib/banner';
import { getJob, setJob, clearJob, patchJob } from '../lib/job';
import { saveTransactions, type SaveResult } from '../lib/save';
import { finishCollection } from '../lib/complete';

const TRANSACTION_URL = 'https://spib.wooribank.com/pib/Dream?withyou=PSINQ0028';

const isLoginPage = (url: string) =>
  url.toLowerCase().includes('login') ||
  url.includes('LGNT') ||
  url.includes('CMLOG') ||
  url.includes('certifi');

const isTransactionPage = (url: string) => url.includes('PSINQ0028');

let banner: Banner | null = null;
let observer: MutationObserver | null = null;
let saveInFlight = false;
let savedOnce = false;
let autoFillAttempted = false;
let advancing = false;
let targetYear = 0;
let targetMonth = 0;

// 조회 후 이 시간(ms) 동안 대상 월 데이터가 안 잡히면 "빈 달"로 보고 다음 달로 전진.
const EMPTY_MONTH_TIMEOUT = 12000;

export function runWoori(): void {
  const job = getJob();
  if (!job?.active || job.bank !== 'woori') return;

  // 30분 지나면 만료
  if (Date.now() - job.startedAt > 30 * 60 * 1000) {
    clearJob();
    return;
  }

  targetYear = job.year;
  targetMonth = job.month;

  if (job.querySent) autoFillAttempted = true;

  setupBanner();
  startTableWatcher();

  if (isTransactionPage(location.href) && !autoFillAttempted) {
    scheduleAutoFill();
  }
}

// ── 배너 ──
function setupBanner() {
  banner = createBanner({
    title: 'MoneyBook 수집 모드 (우리은행)',
    logoText: 'MB',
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

function refreshStep() {
  const url = location.href;
  if (isLoginPage(url)) {
    setStep('로그인을 완료해주세요.');
  } else if (isTransactionPage(url)) {
    if (savedOnce) return;
    setStep('거래내역 페이지 도달 — 날짜 자동 설정 중…');
  } else {
    setStep('거래내역 조회 중…');
  }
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
  return { y: String(y), m: pad2(mo), startD: '01', endD: pad2(endDay) };
}

function setSelectValue(sel: HTMLSelectElement, value: string) {
  sel.value = value;
}

function findQueryButton(): HTMLElement | null {
  return document.getElementById('trnsSearch');
}

let autoFillRetry = 0;

function scheduleAutoFill() {
  setTimeout(() => void tryAutoFill(), 1200);
}

async function tryAutoFill() {
  if (autoFillAttempted || !isTransactionPage(location.href)) return;

  const STDTY = document.querySelector<HTMLSelectElement>('#STDTY');
  const STDTM = document.querySelector<HTMLSelectElement>('#STDTM');
  const STDTD = document.querySelector<HTMLSelectElement>('#STDTD');
  const EDDTY = document.querySelector<HTMLSelectElement>('#EDDTY');
  const EDDTM = document.querySelector<HTMLSelectElement>('#EDDTM');
  const EDDTD = document.querySelector<HTMLSelectElement>('#EDDTD');

  if (!STDTY || !STDTM || !STDTD || !EDDTY || !EDDTM || !EDDTD) {
    if (autoFillRetry < 6) {
      autoFillRetry++;
      setTimeout(() => void tryAutoFill(), 1000);
    } else {
      setStep('날짜 필드를 찾지 못했습니다. 이번 달로 직접 설정 후 조회 버튼을 눌러주세요.');
    }
    return;
  }

  const { y, m, startD, endD } = targetMonthRange();

  const maxAvailableDay = Array.from(EDDTD.options)
    .map((o) => parseInt(o.value, 10))
    .filter((v) => !isNaN(v))
    .reduce((a, b) => Math.max(a, b), 1);
  const safeEndD = String(Math.min(parseInt(endD, 10), maxAvailableDay)).padStart(2, '0');

  setSelectValue(STDTY, y);
  setSelectValue(STDTM, m);
  setSelectValue(STDTD, startD);
  setSelectValue(EDDTY, y);
  setSelectValue(EDDTM, m);
  setSelectValue(EDDTD, safeEndD);

  const stdt = document.querySelector<HTMLInputElement>('#STDT');
  const eddt = document.querySelector<HTMLInputElement>('#EDDT');
  const startVal = `${y}${m}${startD}`;
  const endVal = `${y}${m}${endD}`;
  if (stdt) stdt.value = startVal;
  if (eddt) eddt.value = endVal;

  autoFillAttempted = true;
  patchJob({ querySent: true, querySentAt: Date.now() });

  setStep(`${y}.${m}.${startD} ~ ${y}.${m}.${endD} 설정 완료 — 조회 중…`);

  await new Promise<void>((r) => setTimeout(r, 400));

  const win = window as unknown as Record<string, unknown>;
  if (typeof win['doSubmit'] === 'function') {
    (win['doSubmit'] as () => void)();
    if (stdt) stdt.value = startVal;
    if (eddt) eddt.value = endVal;
  } else {
    const btn = findQueryButton();
    if (btn) btn.click();
    else setStep('조회 버튼을 찾지 못했습니다. 직접 조회 버튼을 눌러주세요.');
  }
}

// ── 데이터 감지/저장 ──
function startTableWatcher() {
  const tryScrape = async () => {
    if (saveInFlight || savedOnce || advancing) return;
    if (!wooriBankAdapter.matches(location.href)) return;
    if (!autoFillAttempted) return;

    const parsed = wooriBankAdapter.parse(document);
    if (parsed.length === 0) return;

    const tx = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth));
    if (tx.length === 0) return;

    const job = getJob();
    if (!job) return;

    saveInFlight = true;
    setStep(`${targetYear}년 ${targetMonth}월 ${tx.length}건 감지. 저장 중…`);
    try {
      const res = await saveTransactions(job.accessToken, 'woori', tx);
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
    if (url !== lastUrl) {
      const wasLogin = isLoginPage(lastUrl);
      lastUrl = url;
      refreshStep();
      if (wasLogin && !isLoginPage(url) && !isTransactionPage(url)) {
        setStep('거래내역 조회 페이지로 이동 중…');
        setTimeout(() => {
          location.href = TRANSACTION_URL;
        }, 600);
      }
      if (isTransactionPage(url) && !autoFillAttempted) {
        scheduleAutoFill();
      }
    }
    void checkEmptyMonthDeadline();
  }, 500);

  observer = new MutationObserver(() => void tryScrape());
  observer.observe(document.body, { childList: true, subtree: true });

  void tryScrape();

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
  if (!isTransactionPage(location.href)) return;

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
