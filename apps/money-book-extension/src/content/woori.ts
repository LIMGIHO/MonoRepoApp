import { findAdapter, wooriBankAdapter } from '@packages/money/adapters';
import type {
  BgToContent,
  ContentRequest,
  ContentResponse,
  ContentToBg,
  OrchestrationState,
} from '../lib/messages';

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
let targetYear = 0;
let targetMonth = 0;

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
  // 페이지 이동 후에도 리다이렉트 방지를 위해 storage에도 기록
  const { orchestration: orch } = await chrome.storage.local.get('orchestration') as { orchestration?: OrchestrationState };
  if (orch) await chrome.storage.local.set({ orchestration: { ...orch, querySent: true } });

  console.log(`[MoneyBook] 날짜 설정: ${startVal} ~ ${endVal} (EDDTD safeEnd=${safeEndD})`);
  setStep(`${y}.${m}.${startD} ~ ${y}.${m}.${endD} 설정 완료 — 조회 중…`);

  await new Promise<void>((r) => setTimeout(r, 400));

  // btn.click() 대신 doSubmit() 직접 호출 — 클릭 감지 우회
  const win = window as Record<string, unknown>;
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
  const tryScrape = async () => {
    if (saveInFlight || savedOnce) return;
    if (!wooriBankAdapter.matches(location.href)) return;
    const tx = wooriBankAdapter.parse(document);
    if (tx.length === 0) return;
    saveInFlight = true;
    setStep(`거래내역 ${tx.length}건 감지. 저장 중…`);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'AUTO_SAVE',
        bank: 'woori',
        transactions: tx,
      } satisfies ContentToBg)) as BgToContent;

      if (res.type === 'SAVED') {
        // 다음 달이 있으면 이어서 수집
        const { orchestration: orch } = await chrome.storage.local.get('orchestration') as { orchestration?: OrchestrationState };
        const nextIndex = (orch?.monthIndex ?? 0) + 1;

        if (orch && nextIndex < orch.months.length) {
          const next = orch.months[nextIndex];
          setStep(
            `✅ ${orch.year}년 ${orch.month}월 완료 (${nextIndex}/${orch.months.length}) — ${next.year}년 ${next.month}월 수집 중…`,
          );
          const updatedOrch: OrchestrationState = {
            ...orch,
            monthIndex: nextIndex,
            year: next.year,
            month: next.month,
            querySent: false,
          };
          await chrome.storage.local.set({ orchestration: updatedOrch });

          // 플래그 리셋 — saveInFlight는 자동 조회가 시작될 때까지 유지해서 기존 데이터 중복 저장 방지
          targetYear = next.year;
          targetMonth = next.month;
          savedOnce = false;
          autoFillAttempted = false;
          autoFillRetry = 0;
          scheduleAutoFill();
          setTimeout(() => { saveInFlight = false; }, 2500);
        } else {
          savedOnce = true;
          setStep(
            `✅ 완료 · 총 ${res.total}건 · 신규 ${res.inserted}건 저장 · 중복 ${res.duplicates}건 (잠시 후 가계부로 돌아갑니다)`,
          );
          setTimeout(async () => {
            await chrome.runtime.sendMessage({ type: 'COLLECTION_COMPLETE' } satisfies ContentToBg);
          }, 1500);
        }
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
  }, 500);

  // DOM 변화 → 표 등장 감지
  observer = new MutationObserver(() => {
    void tryScrape();
  });
  observer.observe(document.body, { childList: true, subtree: true });

  void tryScrape();

  (window as unknown as { __mbUrlTimer: number }).__mbUrlTimer = urlTimer as unknown as number;
}

function teardown() {
  observer?.disconnect();
  observer = null;
  const timer = (window as unknown as { __mbUrlTimer?: number }).__mbUrlTimer;
  if (timer) clearInterval(timer);
}
