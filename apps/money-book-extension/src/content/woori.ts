import { findAdapter, wooriBankAdapter } from '@packages/money/adapters';
import type {
  BgToContent,
  ContentRequest,
  ContentResponse,
  ContentToBg,
  OrchestrationState,
} from '../lib/messages';
import { inTargetMonth } from '../lib/month';

// ============================================================
// 팝업 트리거: 백그라운드의 EXTRACT 메시지에 응답
// ============================================================
chrome.runtime.onMessage.addListener(
  (msg: ContentRequest, _sender, sendResponse) => {
    if (msg.type !== 'EXTRACT') return false;
    const adapter = findAdapter(location.href);
    if (!adapter) {
      sendResponse({ type: 'NOT_SUPPORTED' } satisfies ContentResponse);
      return false;
    }
    try {
      const transactions = adapter.parse(document);
      sendResponse({
        type: 'EXTRACTED',
        bank: adapter.id,
        transactions,
      } satisfies ContentResponse);
    } catch (e) {
      console.error('[MoneyBook] parse error', e);
      sendResponse({ type: 'NOT_SUPPORTED' } satisfies ContentResponse);
    }
    return false;
  },
);

// ============================================================
// 오케스트레이션 모드: 웹앱에서 "수집 시작" 한 경우의 자동 흐름
// ============================================================

const TRANSACTION_URL =
  'https://spib.wooribank.com/pib/Dream?withyou=PSINQ0028';

const isLoginPage = (url: string) =>
  url.toLowerCase().includes('login') ||
  url.includes('LGNT') ||
  url.includes('CMLOG') ||
  url.includes('certifi');

const isTransactionPage = (url: string) => url.includes('PSINQ0028');

let banner: HTMLElement | null = null;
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

// 조회를 보낸 뒤 이 시간(ms) 동안 대상 월 데이터가 안 잡히면 "빈 달"로 보고 다음 달로 넘어간다.
// (예전엔 데이터가 0건이면 멈춰버려서 이후 달이 통째로 누락됐다)
const EMPTY_MONTH_TIMEOUT = 12000;

(async function bootstrapOrchestration() {
  const { orchestration } = (await chrome.storage.local.get('orchestration')) as {
    orchestration?: OrchestrationState;
  };
  if (!orchestration?.active || orchestration.bank !== 'woori') return;

  // 30분 지나면 만료
  if (Date.now() - orchestration.startedAt > 30 * 60 * 1000) {
    await chrome.storage.local.remove('orchestration');
    return;
  }

  targetYear  = orchestration.year;
  targetMonth = orchestration.month;

  // 이미 조회 버튼을 눌렀으면 리다이렉트 금지 플래그 복원
  if (orchestration.querySent) autoFillAttempted = true;

  setupBanner(orchestration);
  startTableWatcher(orchestration);

  // 거래내역 페이지에 이미 도달해 있고 아직 조회 안 했으면 날짜 자동 입력
  if (isTransactionPage(location.href) && !autoFillAttempted) {
    scheduleAutoFill();
  }
})();

// ============================================================
// 배너 UI
// ============================================================

function setupBanner(state: OrchestrationState) {
  banner = document.createElement('div');
  banner.id = '__mb_banner__';
  banner.innerHTML = `
    <div class="mb-row">
      <div class="mb-logo">MB</div>
      <div class="mb-text">
        <strong>MoneyBook 수집 모드</strong>
        <span id="__mb_step__">상태 확인 중…</span>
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
    #__mb_banner__ .mb-row { display: flex; align-items: center; gap: 12px; max-width: 1200px; margin: 0 auto; }
    #__mb_banner__ .mb-logo { width: 24px; height: 24px; border-radius: 6px; background: #fff; color: #111; font-weight: 700; display: grid; place-items: center; font-size: 11px; }
    #__mb_banner__ .mb-text { flex: 1; display: flex; flex-direction: column; gap: 2px; }
    #__mb_banner__ .mb-text strong { font-weight: 600; }
    #__mb_banner__ .mb-text span { opacity: .8; font-size: 12px; }
    #__mb_banner__ .mb-cancel { background: transparent; color: #fff; border: 1px solid rgba(255,255,255,.3); padding: 4px 10px; border-radius: 6px; font-size: 12px; cursor: pointer; }
    #__mb_banner__ .mb-cancel:hover { background: rgba(255,255,255,.1); }
  `;
  document.head.appendChild(style);
  document.documentElement.appendChild(banner);

  document.getElementById('__mb_cancel__')?.addEventListener('click', async () => {
    await chrome.storage.local.remove('orchestration');
    teardown();
    setStep('수집을 취소했습니다.');
  });

  refreshStep();
}

function setStep(text: string) {
  const el = document.getElementById('__mb_step__');
  if (el) el.textContent = text;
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

// ============================================================
// 날짜 자동 입력 + 조회 클릭
// ============================================================

/**
 * 수집 대상 월의 1일 ~ 말일(or 오늘) 반환.
 * 우리은행 select 는 년(YYYY), 월(MM), 일(DD) 별도 사용.
 * 종료일: 당월이면 오늘, 과거 월이면 말일 (미래 날짜는 은행에서 거부)
 */
function targetMonthRange() {
  const now = new Date();
  const y = targetYear  || now.getFullYear();
  const mo = targetMonth || (now.getMonth() + 1);

  const isCurrentMonth = y === now.getFullYear() && mo === now.getMonth() + 1;
  const lastDay = new Date(y, mo, 0).getDate(); // 해당 월 말일
  const endDay = isCurrentMonth ? now.getDate() : lastDay;

  const pad2 = (n: number) => String(n).padStart(2, '0');
  return {
    y: String(y),
    m: pad2(mo),
    startD: '01',
    endD: pad2(endDay),
  };
}

/**
 * <select> UI 값만 조용히 세팅 — change 이벤트 발생 없음.
 * calValidateAndSetVal 을 호출하면 페이지 이동이 발생하므로 이벤트를 띄우지 않는다.
 * 실제 제출값은 히든 input(#STDT, #EDDT)을 직접 세팅한다.
 */
function setSelectValue(sel: HTMLSelectElement, value: string) {
  sel.value = value;
}

/** 조회 버튼 — 우리은행 PSINQ0028 고정 id */
function findQueryButton(): HTMLElement | null {
  return document.getElementById('trnsSearch');
}

let autoFillRetry = 0;

function scheduleAutoFill() {
  setTimeout(() => tryAutoFill(), 1200);
}

async function tryAutoFill() {
  if (autoFillAttempted || !isTransactionPage(location.href)) return;

  // 우리은행 PSINQ0028 날짜 select 의 고정 ID:
  //   시작일: STDTY(년) STDTM(월) STDTD(일)  → hidden STDT
  //   종료일: EDDTY(년) EDDTM(월) EDDTD(일)  → hidden EDDT
  const STDTY = document.querySelector<HTMLSelectElement>('#STDTY');
  const STDTM = document.querySelector<HTMLSelectElement>('#STDTM');
  const STDTD = document.querySelector<HTMLSelectElement>('#STDTD');
  const EDDTY = document.querySelector<HTMLSelectElement>('#EDDTY');
  const EDDTM = document.querySelector<HTMLSelectElement>('#EDDTM');
  const EDDTD = document.querySelector<HTMLSelectElement>('#EDDTD');

  if (!STDTY || !STDTM || !STDTD || !EDDTY || !EDDTM || !EDDTD) {
    if (autoFillRetry < 6) {
      autoFillRetry++;
      console.log(`[MoneyBook] 날짜 select 미발견, 재시도 ${autoFillRetry}/6`);
      setTimeout(() => tryAutoFill(), 1000);
    } else {
      setStep('날짜 필드를 찾지 못했습니다. 이번 달로 직접 설정 후 조회 버튼을 눌러주세요.');
    }
    return;
  }

  const { y, m, startD, endD } = targetMonthRange();

  // EDDTD 가용 옵션 max 구하기 (현재 달 기준 옵션이 30까지만 있을 수 있음)
  const maxAvailableDay = Array.from(EDDTD.options)
    .map((o) => parseInt(o.value, 10))
    .filter((v) => !isNaN(v))
    .reduce((a, b) => Math.max(a, b), 1);
  const safeEndD = String(Math.min(parseInt(endD, 10), maxAvailableDay)).padStart(2, '0');

  // select UI 업데이트 (이벤트 없이)
  setSelectValue(STDTY, y);   setSelectValue(STDTM, m);   setSelectValue(STDTD, startD);
  setSelectValue(EDDTY, y);   setSelectValue(EDDTM, m);   setSelectValue(EDDTD, safeEndD);

  // 히든 input에는 정확한 날짜 직접 세팅 (doSubmit이 이걸 읽도록)
  const stdt = document.querySelector<HTMLInputElement>('#STDT');
  const eddt = document.querySelector<HTMLInputElement>('#EDDT');
  const startVal = `${y}${m}${startD}`;
  const endVal   = `${y}${m}${endD}`;
  if (stdt) stdt.value = startVal;
  if (eddt) eddt.value = endVal;

  autoFillAttempted = true;
  // 페이지 이동 후에도 리다이렉트 방지를 위해 storage에도 기록 + 빈 달 타임아웃 기준 시각 기록
  const { orchestration: orch } = await chrome.storage.local.get('orchestration') as { orchestration?: OrchestrationState };
  if (orch) await chrome.storage.local.set({ orchestration: { ...orch, querySent: true, querySentAt: Date.now() } });

  console.log(`[MoneyBook] 날짜 설정: ${startVal} ~ ${endVal} (EDDTD safeEnd=${safeEndD})`);
  setStep(`${y}.${m}.${startD} ~ ${y}.${m}.${endD} 설정 완료 — 조회 중…`);

  await new Promise<void>((r) => setTimeout(r, 400));

  // btn.click() 대신 doSubmit() 직접 호출 — 클릭 감지 우회
  const win = window as unknown as Record<string, unknown>;
  if (typeof win['doSubmit'] === 'function') {
    console.log('[MoneyBook] doSubmit() 직접 호출');
    // doSubmit이 hidden input을 덮어쓸 수 있으므로 호출 직후 재세팅
    (win['doSubmit'] as () => void)();
    if (stdt) stdt.value = startVal;
    if (eddt) eddt.value = endVal;
  } else {
    const btn = findQueryButton();
    if (btn) {
      console.log('[MoneyBook] 조회 버튼 click()', btn);
      btn.click();
    } else {
      setStep('조회 버튼을 찾지 못했습니다. 직접 조회 버튼을 눌러주세요.');
    }
  }
}

// ============================================================
// 거래 데이터 감지 및 저장
// ============================================================

function startTableWatcher(state: OrchestrationState) {
  // 1단계: 대상 월 행을 감지하면 즉시 저장하지 않고, 행 수가 안정될 때까지
  // settle 타이머를 (재)무장한다. 레이지 렌더로 행이 계속 늘어나는 동안에는
  // 타이머가 계속 뒤로 밀려, 마지막 행까지 다 그려진 뒤에 commit 된다.
  const tryScrape = () => {
    if (saveInFlight || savedOnce || advancing) return;
    if (!wooriBankAdapter.matches(location.href)) return;
    // 아직 이 달 조회 요청을 보내지 않았으면 화면의 기본/잔존 표는 무시한다.
    if (!autoFillAttempted) return;

    const parsed = wooriBankAdapter.parse(document);
    if (parsed.length === 0) return;

    // 대상 월에 속하는 거래만 본다.
    // (기본 표/이전 달 잔존 표가 한 달의 슬롯을 가로채는 것을 차단)
    const count = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth)).length;
    if (count === 0) return; // 화면 표가 대상 월과 무관 → 조회 결과 렌더를 더 기다린다.

    // 행 수가 바뀌었을 때만 타이머를 재무장한다(아직 렌더 중 → 더 기다림).
    // 배너 갱신 등 무관한 DOM 변화로는 타이머를 리셋하지 않아야, 마지막 행 이후
    // RENDER_SETTLE_MS 가 지나면 확실히 commit 된다.
    if (count !== pendingCount) {
      pendingCount = count;
      setStep(`${targetYear}년 ${targetMonth}월 ${count}건 렌더 중… 안정화 대기`);
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { void commitScrape(); }, RENDER_SETTLE_MS);
    } else if (settleTimer === null) {
      // 행 수는 그대로지만 아직 타이머가 없으면(첫 안정 상태) 한 번 무장.
      settleTimer = setTimeout(() => { void commitScrape(); }, RENDER_SETTLE_MS);
    }
  };

  // 2단계: 행 수가 RENDER_SETTLE_MS 동안 더 늘지 않아 안정됨 → 최신 표를 다시 파싱해 저장.
  const commitScrape = async () => {
    settleTimer = null; // 타이머 실행됨 → id 비움(재무장/재시도 가능하도록)
    if (saveInFlight || savedOnce || advancing) return;
    if (!wooriBankAdapter.matches(location.href) || !autoFillAttempted) return;

    const parsed = wooriBankAdapter.parse(document);
    const tx = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth));
    if (tx.length === 0) return;

    // 대기 사이에 행이 더 늘었으면 아직 렌더 중 → 한 번 더 안정화 대기.
    if (tx.length !== pendingCount) {
      pendingCount = tx.length;
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => { void commitScrape(); }, RENDER_SETTLE_MS);
      return;
    }

    saveInFlight = true;
    setStep(`${targetYear}년 ${targetMonth}월 ${tx.length}건 감지. 저장 중…`);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'AUTO_SAVE',
        bank: 'woori',
        transactions: tx,
      } satisfies ContentToBg)) as BgToContent;

      if (res.type === 'SAVED') {
        await advanceMonth('saved', res);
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
  };

  // URL 변경 감지 (SPA 내부 이동)
  let lastUrl = location.href;
  const urlTimer = setInterval(() => {
    const url = location.href;
    if (url !== lastUrl) {
      const wasLogin = isLoginPage(lastUrl);
      lastUrl = url;
      refreshStep();
      // 로그인 완료 후 → 거래내역 페이지로 1회만 이동
      if (wasLogin && !isLoginPage(url) && !isTransactionPage(url)) {
        setStep('거래내역 조회 페이지로 이동 중…');
        setTimeout(() => { location.href = TRANSACTION_URL; }, 600);
      }
      // 거래내역 페이지 도달 → 날짜 자동 입력
      if (isTransactionPage(url) && !autoFillAttempted) {
        scheduleAutoFill();
      }
    }
    // 빈 달(0건) 감지 → 멈추지 않고 다음 달로 전진
    void checkEmptyMonthDeadline();
  }, 500);

  // DOM 변화 → 표 등장 감지
  observer = new MutationObserver(() => {
    void tryScrape();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  void tryScrape();

  (window as unknown as { __mbUrlTimer: number }).__mbUrlTimer = urlTimer as unknown as number;
}

/**
 * 현재 달 처리를 끝내고 다음 달로 넘어가거나(없으면) 수집을 마무리한다.
 * - reason 'saved': 대상 월 데이터를 저장하고 넘어감
 * - reason 'empty': 대상 월에 데이터가 없어(타임아웃) 넘어감
 * 저장 성공 경로와 빈 달 타임아웃 경로가 같은 전진 로직을 공유한다.
 */
async function advanceMonth(reason: 'saved' | 'empty', savedRes?: BgToContent) {
  if (advancing || savedOnce) return;
  advancing = true;

  const { orchestration: orch } = (await chrome.storage.local.get('orchestration')) as {
    orchestration?: OrchestrationState;
  };
  if (!orch) { advancing = false; return; }

  const nextIndex = orch.monthIndex + 1;
  if (nextIndex < orch.months.length) {
    const next = orch.months[nextIndex];
    setStep(
      reason === 'empty'
        ? `⏭️ ${orch.year}년 ${orch.month}월 0건 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`
        : `✅ ${orch.year}년 ${orch.month}월 완료 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`,
    );
    const updatedOrch: OrchestrationState = {
      ...orch,
      monthIndex: nextIndex,
      year: next.year,
      month: next.month,
      querySent: false,
      querySentAt: 0,
    };
    await chrome.storage.local.set({ orchestration: updatedOrch });

    targetYear = next.year;
    targetMonth = next.month;
    savedOnce = false;
    autoFillAttempted = false;
    autoFillRetry = 0;
    // 다음 달 표는 처음부터 다시 안정화 대기 → settle 상태 초기화
    pendingCount = -1;
    if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
    scheduleAutoFill();
    // saveInFlight/advancing 은 다음 조회가 시작될 때까지 유지 → 잔존 표 중복 저장/이중 전진 방지
    setTimeout(() => { saveInFlight = false; advancing = false; }, 2500);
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
    setTimeout(async () => {
      await chrome.runtime.sendMessage({ type: 'COLLECTION_COMPLETE' } satisfies ContentToBg);
    }, 1500);
  }
}

/**
 * 조회를 보낸 뒤 EMPTY_MONTH_TIMEOUT 동안 대상 월 데이터가 안 잡히면
 * 그 달은 거래가 없는 것으로 보고 다음 달로 전진한다(멈춤 방지).
 */
async function checkEmptyMonthDeadline() {
  if (savedOnce || saveInFlight || advancing) return;
  if (!autoFillAttempted) return;                  // 조회를 보낸 달에 대해서만 판정
  if (!isTransactionPage(location.href)) return;

  const { orchestration: orch } = (await chrome.storage.local.get('orchestration')) as {
    orchestration?: OrchestrationState;
  };
  const sentAt = orch?.querySentAt ?? 0;
  if (!sentAt) return;
  if (Date.now() - sentAt < EMPTY_MONTH_TIMEOUT) return;

  await advanceMonth('empty');
}

function teardown() {
  observer?.disconnect();
  observer = null;
  if (settleTimer) { clearTimeout(settleTimer); settleTimer = null; }
  const timer = (window as unknown as { __mbUrlTimer?: number }).__mbUrlTimer;
  if (timer) clearInterval(timer);
}
