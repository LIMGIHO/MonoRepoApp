import type { PopupRequest, PopupResponse } from '../lib/messages';

const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T;

const statusEl = $('status');
const notConnectedSection = $('not-connected');
const connectedSection = $('connected');
const resultSection = $('result');
const pageHint = $('page-hint');
const resultText = $('result-text');
const collectBtn = $<HTMLButtonElement>('collect');
const collectAgainBtn = $<HTMLButtonElement>('collect-again');
const openWebappBtn = $<HTMLButtonElement>('open-webapp');
const openDashboardLink = $<HTMLAnchorElement>('open-dashboard');

function send<T extends PopupResponse = PopupResponse>(
  msg: PopupRequest,
): Promise<T> {
  return new Promise((resolve) =>
    chrome.runtime.sendMessage(msg, (res) => resolve(res as T)),
  );
}

function setStatus(text: string, cls: 'loading' | 'ok' | 'none' | 'error') {
  statusEl.textContent = text;
  statusEl.className = `status ${cls}`;
}

function show(section: 'not-connected' | 'connected' | 'result') {
  notConnectedSection.hidden = section !== 'not-connected';
  connectedSection.hidden = section !== 'connected';
  resultSection.hidden = section !== 'result';
}

async function init() {
  show('connected'); // 기본값
  setStatus('상태 확인 중…', 'loading');

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = tab?.url ?? '';
  const isWoori = url.includes('spib.wooribank.com');

  const auth = await send({ type: 'AUTH_STATUS' });
  if (auth.type === 'AUTH_OK') {
    setStatus(auth.email ? `연결됨 · ${auth.email}` : '연결됨', 'ok');
    show('connected');
    if (!isWoori) {
      pageHint.innerHTML =
        '현재 탭이 우리은행 거래내역 페이지가 아닙니다.<br />' +
        '<code>spib.wooribank.com</code> 의 거래내역 조회 화면에서 사용해주세요.';
      collectBtn.disabled = true;
    } else {
      pageHint.innerHTML =
        '우리은행 거래내역 페이지 감지됨.<br />' +
        '아래 버튼을 누르면 화면의 표를 수집해 가계부로 보냅니다.';
      collectBtn.disabled = false;
    }
  } else if (auth.type === 'AUTH_NONE') {
    setStatus('웹앱 로그인 필요', 'none');
    show('not-connected');
  } else if (auth.type === 'ERROR') {
    setStatus(`오류: ${auth.message}`, 'error');
    show('not-connected');
  }
}

async function collect() {
  collectBtn.disabled = true;
  setStatus('수집 중…', 'loading');

  const res = await send({ type: 'COLLECT_CURRENT_TAB' });
  if (res.type === 'COLLECT_RESULT') {
    resultText.innerHTML =
      `<strong>${res.bank}</strong> · 총 ${res.total}건<br />` +
      `신규 ${res.inserted}건 저장 · 중복 ${res.duplicates}건 건너뜀`;
    setStatus('완료', 'ok');
    show('result');
  } else if (res.type === 'AUTH_NONE') {
    setStatus('웹앱 로그인 필요', 'none');
    show('not-connected');
  } else if (res.type === 'ERROR') {
    setStatus('실패', 'error');
    resultText.textContent = res.message;
    show('result');
  }
  collectBtn.disabled = false;
}

collectBtn.addEventListener('click', collect);
collectAgainBtn.addEventListener('click', () => {
  show('connected');
  collect();
});
openWebappBtn.addEventListener('click', () => {
  chrome.tabs.create({ url: `${__WEBAPP_URL__}/login` });
});
openDashboardLink.addEventListener('click', (e) => {
  e.preventDefault();
  chrome.tabs.create({ url: __WEBAPP_URL__ });
});

init();
