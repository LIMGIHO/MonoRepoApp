// MoneyBook 웹앱 페이지에서 동작하는 부분.
// 확장의 externally_connectable(chrome.runtime.sendMessage) 트리거를 window.postMessage 로 대체.
//   - 웹앱(collect-button) → 유저스크립트:  { source:'moneybook-app', type:'mb:collect'|'mb:ping', ... }
//   - 유저스크립트 → 웹앱:                  { source:'moneybook-userscript', type:'mb:ready'|'mb:pong'|'mb:started', ... }
// 토큰은 웹앱이 이미 보유한 Supabase 세션에서 꺼내 전달(확장 sendMessage 와 동일 신뢰모델).
import { BANK_URL, getJob, clearJob, setJob, type Bank, type Job, type MonthItem } from './lib/job';
import { dclear, ddump } from './lib/debug';

const APP = 'moneybook-app';
const US = 'moneybook-userscript';

// 이 머니북 탭이 연 은행 탭의 핸들. 수집 완료 시 이 핸들로 은행 탭을 닫아
// (은행 탭이 returnUrl 로 이동해 머니북 탭이 2개가 되는 문제를 방지) 이 탭만 남긴다.
let bankTab: { close: () => void } | undefined;

interface AppMsg {
  source: typeof APP;
  type: 'mb:ping' | 'mb:collect';
  bank?: Bank;
  months?: MonthItem[];
  accessToken?: string;
  refreshToken?: string;
  returnUrl?: string;
}

function reply(type: string, extra?: Record<string, unknown>) {
  window.postMessage({ source: US, type, version: __USERSCRIPT_VERSION__, ...extra }, location.origin);
}

export function initMoneyBook(): void {
  // 1) 설치 표식 — collect-button 이 dataset 으로 감지
  document.documentElement.dataset.mbUserscript = __USERSCRIPT_VERSION__;
  reply('mb:ready');

  // 2) 완료된 Job 정리 (방금 리로드되어 들어온 경우)
  const existing = getJob();
  if (existing?.status === 'done') {
    clearJob();
    console.log('[MoneyBook] 수집 완료 — 데이터가 갱신되었습니다.');
  }

  // 2-1) 수집 진단 로그 출력 (은행 탭은 닫혀서 못 보므로 여기서 뿌린다)
  const dbg = ddump();
  if (dbg.length) {
    console.log('%c===== MoneyBook 수집 진단 로그 (최근) =====', 'font-weight:bold;color:#0a7d3c');
    console.log(dbg.join('\n'));
    console.log('%c==========================================', 'font-weight:bold;color:#0a7d3c');
  }
  // 수동 확인용: 콘솔에서 mbDebug() 호출
  try {
    (window as unknown as { mbDebug?: () => void }).mbDebug = () => console.log(ddump().join('\n'));
  } catch {
    /* ignore */
  }

  // 3) 웹앱 메시지 수신
  //    ※ Tampermonkey 샌드박스에서는 페이지가 보낸 메시지의 ev.source 가 실제 페이지
  //      window(unsafeWindow)라, 샌드박스 window 와 !== 가 되어 메시지를 놓친다.
  //      따라서 ev.source 동일성 대신 origin + data.source 로 검증한다.
  window.addEventListener('message', (ev: MessageEvent) => {
    if (ev.origin !== location.origin) return;
    const data = ev.data as AppMsg | undefined;
    if (!data || data.source !== APP) return;

    if (data.type === 'mb:ping') {
      reply('mb:pong');
      return;
    }

    if (data.type === 'mb:collect') {
      handleCollect(data);
    }
  });

  // 4) 다른 탭(은행 탭)에서 수집 완료 → 이 탭 새로고침으로 새 데이터 반영
  //    (GM_addValueChangeListener 는 다른 탭의 변경도 수신)
  GM_addValueChangeListener('mb_job', (_k, _old, next) => {
    const job = next as Job | undefined;
    if (job?.status === 'done') {
      // 수집을 시작한 머니북 탭에서만 bankTab 핸들이 존재 → 은행 탭을 닫는다.
      // (은행 탭은 fallback 으로 returnUrl 이동도 하지만, 정상 흐름에선 먼저 닫혀 중복 탭이 안 생김)
      try {
        bankTab?.close();
      } catch {
        /* ignore */
      }
      bankTab = undefined;
      // 무한 리로드 방지: 리로드 후 initMoneyBook 의 (2)에서 clearJob 함
      setTimeout(() => location.reload(), 400);
    }
  });
}

function handleCollect(msg: AppMsg) {
  const bank = msg.bank;
  const months = msg.months ?? [];
  if (!bank || !months.length || !msg.accessToken || !msg.refreshToken) {
    reply('mb:error', { message: '수집 요청 정보가 부족합니다.' });
    return;
  }

  dclear(); // 새 수집 시작 → 이전 진단 로그 초기화
  const job: Job = {
    active: true,
    bank,
    startedAt: Date.now(),
    returnUrl: msg.returnUrl || location.href,
    months,
    monthIndex: 0,
    year: months[0].year,
    month: months[0].month,
    accessToken: msg.accessToken,
    refreshToken: msg.refreshToken,
    status: 'running',
  };
  setJob(job);

  // 은행 탭 열기 — GM_openInTab 은 팝업 차단 영향을 받지 않음
  // 반환된 핸들을 보관해두고, 수집 완료 시 이 탭에서 직접 닫는다.
  bankTab = GM_openInTab(BANK_URL[bank], { active: true, insert: true, setParent: true });
  reply('mb:started', { bank });
}
