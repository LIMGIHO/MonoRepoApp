// 우리은행 수집 오케스트레이션 (확장 content/woori.ts 포팅).
import { wooriBankAdapter } from '@packages/money/adapters';
import { inTargetMonth } from '../lib/month';
import { createBanner, type Banner } from '../lib/banner';
import { getJob, setJob, clearJob, patchJob } from '../lib/job';
import { saveTransactions, type SaveResult } from '../lib/save';
import { finishCollection } from '../lib/complete';
import { dlog } from '../lib/debug';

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

// 레이지 렌더 대응: 대상 월 행이 감지돼도 바로 저장하지 않고,
// 행 수가 이 시간(ms) 동안 더 늘지 않아 "안정"될 때까지 기다렸다 저장한다.
// (표가 점진적으로 그려질 때 앞부분만 저장하고 다음 달로 넘어가던 버그 방지)
const RENDER_SETTLE_MS = 1200;
let settleTimer: ReturnType<typeof setTimeout> | null = null;
let pendingCount = -1; // 마지막으로 관측한 대상 월 행 수 (안정화 판정용)

// 조회 후 이 시간(ms) 동안 대상 월 데이터가 안 잡히면 "빈 달"로 보고 다음 달로 전진.
const EMPTY_MONTH_TIMEOUT = 12000;

// ── 진단 로그 throttle (tryScrape 가 자주 불려서 중복 억제) ──
let _diagKey = '';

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

  dlog(`runWoori page=${isTransactionPage(location.href) ? 'TX' : (isLoginPage(location.href) ? 'LOGIN' : 'OTHER')} target=${targetYear}-${targetMonth} idx=${job.monthIndex}/${job.months.length} querySent=${!!job.querySent}`);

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

/**
 * w2grid 가상 스크롤 대응: 스크롤해야 행이 DOM 에 렌더되므로, 위→아래로 단계적으로
 * 스크롤해 모든 행을 DOM 에 생성한 뒤 파싱하도록 한다. (렌더된 행은 display:none 으로
 * 남아 textContent 로 읽힌다.) 행 수가 더 늘지 않을 때까지 반복.
 */
async function loadAllGridRows(): Promise<number> {
  const findScroller = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#grid_scrollY_div') ||
    document.querySelector<HTMLElement>('[id$="_scrollY_div"]') ||
    document.querySelector<HTMLElement>('.w2grid [id*="scrollY"]');

  const countRows = (): number => {
    const tbl = Array.from(document.querySelectorAll('table')).find(
      (t) => (t.textContent || '').includes('거래일시') && (t.textContent || '').includes('찾으신금액'),
    );
    return tbl ? tbl.querySelectorAll('tbody tr').length : 0;
  };

  const scroller = findScroller();
  if (!scroller) return countRows();

  let prev = -1;
  let stable = 0;
  // 위→아래로 스크롤하며 행이 더 안 늘 때까지(최대 ~40스텝) 반복.
  for (let i = 0; i < 40 && stable < 2; i++) {
    const step = Math.max(300, scroller.clientHeight - 40);
    scroller.scrollTop = i % 2 === 0 ? scroller.scrollHeight : scroller.scrollTop + step;
    scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 140));
    const now = countRows();
    if (now === prev) stable++;
    else { stable = 0; prev = now; }
  }
  // 다시 맨 위로(저장엔 영향 없지만 화면 정리)
  scroller.scrollTop = 0;
  scroller.dispatchEvent(new Event('scroll', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 120));
  return countRows();
}

// ── 데이터 감지/저장 ──
function startTableWatcher() {
  // 1단계: 대상 월 행을 감지하면 즉시 저장하지 않고, 행 수가 안정될 때까지
  // settle 타이머를 (재)무장한다. 레이지 렌더로 행이 계속 늘어나는 동안에는
  // 타이머가 계속 뒤로 밀려, 마지막 행까지 다 그려진 뒤에 commit 된다.
  const tryScrape = () => {
    if (saveInFlight || savedOnce || advancing) return;
    if (!wooriBankAdapter.matches(location.href)) return;
    if (!autoFillAttempted) return;

    const parsed = wooriBankAdapter.parse(document);
    if (parsed.length === 0) return;

    const count = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth)).length;
    // 진단: 파싱은 됐는데 대상 월 통과가 적/0이면 표본 날짜를 남긴다(throttle).
    const diagKey = `${targetYear}-${targetMonth}:${parsed.length}:${count}`;
    if (diagKey !== _diagKey) {
      _diagKey = diagKey;
      const sample = parsed.slice(0, 3).map((t) => t.occurredAt).join(', ');
      dlog(`detect ${targetYear}-${targetMonth} parsed=${parsed.length} inTarget=${count} sample=[${sample}]`);
    }
    if (count === 0) return;

    // 행 수가 바뀌었을 때만 타이머를 재무장한다(아직 렌더 중 → 더 기다림).
    // 배너 갱신 등 무관한 DOM 변화로는 타이머를 리셋하지 않아야, 마지막 행 이후
    // RENDER_SETTLE_MS 가 지나면 확실히 commit 된다.
    if (count !== pendingCount) {
      pendingCount = count;
      setStep(`${targetYear}년 ${targetMonth}월 ${count}건 렌더 중… 안정화 대기`);
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { void commitScrape(); }, RENDER_SETTLE_MS);
    } else if (settleTimer === null) {
      settleTimer = setTimeout(() => { void commitScrape(); }, RENDER_SETTLE_MS);
    }
  };

  // 2단계: 행 수가 RENDER_SETTLE_MS 동안 더 늘지 않아 안정됨 → 최신 표를 다시 파싱해 저장.
  const commitScrape = async () => {
    settleTimer = null; // 타이머 실행됨 → id 비움(재무장/재시도 가능하도록)
    if (saveInFlight || savedOnce || advancing) return;
    if (!wooriBankAdapter.matches(location.href) || !autoFillAttempted) return;

    // 가상 스크롤 그리드의 모든 행을 DOM 에 렌더시킨 뒤 파싱(핵심 수정).
    const domRows = await loadAllGridRows();
    if (saveInFlight || savedOnce || advancing) return; // 스크롤 대기 중 상태 변할 수 있음
    const parsed = wooriBankAdapter.parse(document);
    const tx = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth));
    dlog(`commitScrape ${targetYear}-${targetMonth} domRows=${domRows} parsed=${parsed.length} inTarget=${tx.length}`);
    if (tx.length === 0) return;

    const job = getJob();
    if (!job) return;

    saveInFlight = true;
    setStep(`${targetYear}년 ${targetMonth}월 ${tx.length}건 감지. 저장 중…`);
    dlog(`COMMIT ${targetYear}-${targetMonth} tx=${tx.length} 저장 시도`);
    try {
      const res = await saveTransactions(job.accessToken, 'woori', tx);
      dlog(`SAVE ${targetYear}-${targetMonth} result=${res.type}` + (res.type === 'SAVED' ? ` total=${res.total} inserted=${res.inserted} dup=${res.duplicates}` : ` msg=${'message' in res ? res.message : ''}`));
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
  dlog(`ADVANCE reason=${reason} from ${orch.year}-${orch.month} (idx ${orch.monthIndex} -> ${orch.monthIndex + 1}/${orch.months.length})`);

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
    // 다음 달 표는 처음부터 다시 안정화 대기 → settle 상태 초기화
    pendingCount = -1;
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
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

  dlog(`EMPTY-TIMEOUT ${targetYear}-${targetMonth} (${EMPTY_MONTH_TIMEOUT}ms 동안 대상월 데이터 미감지)`);
  await advanceMonth('empty');
}

function teardown() {
  observer?.disconnect();
  observer = null;
  if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
  const timer = (window as unknown as { __mbUrlTimer?: number }).__mbUrlTimer;
  if (timer) clearInterval(timer);
}
