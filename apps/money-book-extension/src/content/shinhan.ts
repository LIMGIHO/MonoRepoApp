import { shinhanBankAdapter } from '@packages/money/adapters';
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
    try {
      const transactions = shinhanBankAdapter.parse(document);
      sendResponse({
        type: 'EXTRACTED',
        bank: 'shinhan',
        transactions,
      } satisfies ContentResponse);
    } catch (e) {
      console.error('[MoneyBook] shinhan parse error', e);
      sendResponse({ type: 'NOT_SUPPORTED' } satisfies ContentResponse);
    }
    return false;
  },
);

// ============================================================
// 오케스트레이션 모드: 웹앱에서 "신한은행 수집 시작" 한 경우
// ============================================================

const DATE_FR_ID = 'wfr_searchCalendar_ica_fr_input';
const DATE_TO_ID = 'wfr_searchCalendar_ica_to_input';
// 기간유형 직접입력 라디오 (0=당일, 1=1주일, 2=1개월, 3=3개월, 4=직접입력)
const RADIO_DIRECT_ID = 'wfr_searchCalendar_rad_gigan_input_4';

let banner: HTMLElement | null = null;
let observer: MutationObserver | null = null;
let saveInFlight = false;
let savedOnce = false;
let autoFillAttempted = false;
let advancing = false;
let scheduleAutoFillPending = false;
let targetYear = 0;
let targetMonth = 0;

// 조회를 보낸 뒤 이 시간(ms) 동안 대상 월 데이터가 안 잡히면 "빈 달"로 보고 다음 달로 넘어간다.
const EMPTY_MONTH_TIMEOUT = 12000;

(async function bootstrapOrchestration() {
  const { orchestration } = (await chrome.storage.local.get(
    'orchestration',
  )) as { orchestration?: OrchestrationState };
  if (!orchestration?.active || orchestration.bank !== 'shinhan') return;

  // 30분 지나면 만료
  if (Date.now() - orchestration.startedAt > 30 * 60 * 1000) {
    await chrome.storage.local.remove('orchestration');
    return;
  }

  targetYear = orchestration.year;
  targetMonth = orchestration.month;

  if (orchestration.querySent) autoFillAttempted = true;

  setupBanner(orchestration);
  startTableWatcher(orchestration);

  // 초기 진행 점검 (거래내역 폼 있으면 자동입력, 로그인 완료면 페이지 이동)
  maybeAdvance();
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

  document
    .getElementById('__mb_cancel__')
    ?.addEventListener('click', async () => {
      await chrome.storage.local.remove('orchestration');
      teardown();
      setStep('수집을 취소했습니다.');
    });

  void state; // 초기 배너 표시용으로 state 참조
  refreshStep();
}

function setStep(text: string) {
  const el = document.getElementById('__mb_step__');
  if (el) el.textContent = text;
}

const TX_URL = 'https://bank.shinhan.com/index.jsp#010101100010';
const TX_HASH = '#010101100010';
const NAV_FLAG = '__mb_shinhan_nav__';

/** 거래내역 조회 폼(날짜 입력)이 떠 있는가 */
function isOnTransactionPage(): boolean {
  return !!document.getElementById(DATE_FR_ID);
}

/** 로그인 완료 여부 추정: 보이는 비밀번호 입력 없음 + 로그아웃 링크 존재 */
function isLoggedIn(): boolean {
  const visiblePw = Array.from(
    document.querySelectorAll<HTMLInputElement>('input[type="password"]'),
  ).some((el) => el.offsetParent !== null);
  if (visiblePw) return false;

  return Array.from(
    document.querySelectorAll<HTMLElement>('a, button, span, li'),
  ).some((el) => {
    const t = (el.textContent ?? '').trim();
    return t === '로그아웃' || /^LOG\s?OUT$/i.test(t);
  });
}

/**
 * 진행 상태 점검 — 배너 갱신 + 로그인 후 거래내역 페이지 자동 이동.
 * URL 타이머/뮤테이션 옵저버에서 주기적으로 호출.
 */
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
        // 이미 해당 해시인데 폼이 없으면 풀 리로드 (세션 반영된 상태로 재진입)
        location.reload();
      }
    } else {
      setStep(
        '거래내역(출금/입금내역) 메뉴를 직접 눌러주세요. 표가 나타나면 자동 수집됩니다.',
      );
    }
  } else {
    setStep('로그인을 완료해주세요.');
  }
}

function refreshStep() {
  maybeAdvance();
}

// ============================================================
// 날짜 자동 입력 + 조회 클릭
// ============================================================

function targetMonthRange() {
  const now = new Date();
  const y = targetYear || now.getFullYear();
  const mo = targetMonth || now.getMonth() + 1;
  const isCurrentMonth =
    y === now.getFullYear() && mo === now.getMonth() + 1;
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

/** w2ui 조회 버튼 탐색 */
function findQueryButton(): HTMLElement | null {
  // 1. title 또는 aria-label 속성으로 직접 찾기
  const byAttr = document.querySelector<HTMLElement>(
    '[title="조회"],[aria-label="조회"]',
  );
  if (byAttr) return byAttr;

  // 2. button 요소 중 텍스트가 정확히 "조회"
  for (const el of document.querySelectorAll<HTMLButtonElement>('button')) {
    if ((el.textContent ?? '').trim() === '조회') return el;
  }

  // 3. w2ui 스타일 div/span/a 중 class에 btn 포함 + 텍스트 "조회"
  for (const el of document.querySelectorAll<HTMLElement>(
    '[class*="btn"],[class*="Btn"]',
  )) {
    if ((el.textContent ?? '').trim() === '조회') return el;
  }

  // 4. id 패턴 (btnInq, inqBtn, btnSearch 등)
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

  const frEl = document.getElementById(
    DATE_FR_ID,
  ) as HTMLInputElement | null;
  const toEl = document.getElementById(
    DATE_TO_ID,
  ) as HTMLInputElement | null;

  if (!frEl || !toEl) {
    if (autoFillRetry < 8) {
      autoFillRetry++;
      console.log(
        `[MoneyBook] 신한 날짜 필드 미발견, 재시도 ${autoFillRetry}/8`,
      );
      setTimeout(() => void tryAutoFill(), 1000);
    } else {
      setStep(
        '날짜 필드를 찾지 못했습니다. 로그인 후 날짜를 직접 설정해주세요.',
      );
    }
    return;
  }

  const { frDate, toDate } = targetMonthRange();

  // 직접입력 라디오 클릭
  const radioEl = document.getElementById(
    RADIO_DIRECT_ID,
  ) as HTMLInputElement | null;
  if (radioEl && !radioEl.checked) {
    radioEl.click();
    await new Promise<void>((r) => setTimeout(r, 300));
  }

  setInputValue(frEl, frDate);
  setInputValue(toEl, toDate);

  autoFillAttempted = true;

  // storage에 querySent 기록 (페이지 이동 후 재진입 시 중복 클릭 방지) + 빈 달 타임아웃 기준 시각
  const { orchestration: orch } = (await chrome.storage.local.get(
    'orchestration',
  )) as { orchestration?: OrchestrationState };
  if (orch) {
    await chrome.storage.local.set({
      orchestration: { ...orch, querySent: true, querySentAt: Date.now() },
    });
  }

  console.log(`[MoneyBook] 신한 날짜 설정: ${frDate} ~ ${toDate}`);
  setStep(`${frDate} ~ ${toDate} 설정 완료 — 조회 중…`);

  await new Promise<void>((r) => setTimeout(r, 500));

  const btn = findQueryButton();
  if (btn) {
    console.log('[MoneyBook] 신한 조회 버튼 click()', btn);
    btn.click();
  } else {
    // 버튼을 못 찾으면 Enter 키 폴백
    console.log('[MoneyBook] 신한 조회 버튼 미발견 → Enter 키 전송');
    toEl.focus();
    toEl.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }),
    );
    toEl.dispatchEvent(
      new KeyboardEvent('keyup', { key: 'Enter', keyCode: 13, bubbles: true }),
    );
    setStep(`${frDate} ~ ${toDate} — 조회 버튼을 직접 클릭해주세요.`);
  }
}

// ============================================================
// 거래 데이터 감지 및 저장
// ============================================================

function startTableWatcher(state: OrchestrationState) {
  const tryScrape = async () => {
    if (saveInFlight || savedOnce || advancing) return;
    // 아직 이 달 조회 요청을 보내지 않았으면 화면의 기본/잔존 표는 무시한다.
    if (!autoFillAttempted) return;

    const parsed = shinhanBankAdapter.parse(document);
    if (parsed.length === 0) return;

    // 대상 월에 속하는 거래만 저장한다(기본 표/이전 달 잔존 표 차단).
    const tx = parsed.filter((t) => inTargetMonth(t.occurredAt, targetYear, targetMonth));
    if (tx.length === 0) return; // 화면 표가 대상 월과 무관 → 조회 결과 렌더를 더 기다린다.

    saveInFlight = true;
    setStep(`${targetYear}년 ${targetMonth}월 ${tx.length}건 감지. 저장 중…`);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'AUTO_SAVE',
        bank: 'shinhan',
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

  // URL / hash 변경 + 주기적 진행 점검 (로그인 완료 감지 → 거래내역 페이지 이동)
  let lastUrl = location.href;
  const urlTimer = setInterval(() => {
    const url = location.href;
    if (url !== lastUrl) lastUrl = url;
    void tryScrape();
    maybeAdvance();
    // 빈 달(0건) 감지 → 멈추지 않고 다음 달로 전진
    void checkEmptyMonthDeadline();
  }, 1000);

  // DOM 변화 → 표 등장 / 날짜 필드 / 로그인 완료 감지 (스로틀)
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

  (window as unknown as { __mbUrlTimer: number }).__mbUrlTimer =
    urlTimer as unknown as number;
}

/**
 * 현재 달 처리를 끝내고 다음 달로 넘어가거나(없으면) 수집을 마무리한다.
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
    scheduleAutoFillPending = false;
    scheduleAutoFill();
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
  if (!autoFillAttempted) return;
  if (!isOnTransactionPage()) return;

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
  const timer = (window as unknown as { __mbUrlTimer?: number })
    .__mbUrlTimer;
  if (timer) clearInterval(timer);
}
