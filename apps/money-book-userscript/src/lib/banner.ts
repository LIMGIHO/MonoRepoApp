// 수집 모드 배너 UI — 확장 content script 들의 공통 배너를 모듈화.

export interface Banner {
  setStep(text: string): void;
  remove(): void;
}

export function createBanner(opts: {
  title: string;
  logoText?: string;
  logoBg?: string;
  logoColor?: string;
  onCancel: () => void;
}): Banner {
  const el = document.createElement('div');
  el.id = '__mb_banner__';
  el.innerHTML = `
    <div class="mb-row">
      <div class="mb-logo">${opts.logoText ?? 'MB'}</div>
      <div class="mb-text">
        <strong>${opts.title}</strong>
        <span id="__mb_step__">상태 확인 중…</span>
      </div>
      <button id="__mb_cancel__" class="mb-cancel" title="중단">취소</button>
    </div>
  `;
  Object.assign(el.style, {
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
  const logoBg = opts.logoBg ?? '#fff';
  const logoColor = opts.logoColor ?? '#111';
  style.textContent = `
    #__mb_banner__ .mb-row { display:flex; align-items:center; gap:12px; max-width:1200px; margin:0 auto; }
    #__mb_banner__ .mb-logo { width:28px; height:28px; border-radius:6px; background:${logoBg}; color:${logoColor}; font-weight:700; display:grid; place-items:center; font-size:11px; flex-shrink:0; }
    #__mb_banner__ .mb-text { flex:1; display:flex; flex-direction:column; gap:2px; }
    #__mb_banner__ .mb-text strong { font-weight:600; }
    #__mb_banner__ .mb-text span { opacity:.8; font-size:12px; white-space:pre-line; }
    #__mb_banner__ .mb-cancel { background:transparent; color:#fff; border:1px solid rgba(255,255,255,.3); padding:4px 10px; border-radius:6px; font-size:12px; cursor:pointer; }
    #__mb_banner__ .mb-cancel:hover { background:rgba(255,255,255,.1); }
  `;
  document.head.appendChild(style);
  document.documentElement.appendChild(el);

  document.getElementById('__mb_cancel__')?.addEventListener('click', () => opts.onCancel());

  return {
    setStep(text: string) {
      const s = document.getElementById('__mb_step__');
      if (s) s.textContent = text;
    },
    remove() {
      el.remove();
      style.remove();
    },
  };
}
