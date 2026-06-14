'use client';

import { useState } from 'react';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import {
  APP,
  INSTALL_URL,
  detectInstalled,
  isUsMsg,
  useUserscript,
} from '@/lib/use-userscript';

// 수집 동작(액션) 상태 — 유저스크립트 설치 상태(useUserscript) 위에 얹힌다.
type ActionStatus =
  | { kind: 'idle' }
  | { kind: 'running' } // 수집 시작 요청 중
  | { kind: 'done'; total: number }
  | { kind: 'error'; message: string };

const BANK_META: Record<string, { label: string; color: string; bg: string }> = {
  woori:    { label: '우리은행',   color: '#fff', bg: '#004A97' },
  shinhan:  { label: '신한은행',   color: '#fff', bg: '#0046FF' },
  naverpay: { label: '네이버페이', color: '#fff', bg: '#03C75A' },
};

/** mb:collect 전송 → mb:started 응답 대기 (타임아웃 시 폴백 처리) */
function startCollection(
  bank: string,
  accessToken: string,
  refreshToken: string,
  months: { year: number; month: number }[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window) return;
      if (!isUsMsg(ev.data)) return;
      if (ev.data.type === 'mb:started') {
        settled = true;
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
        resolve();
      } else if (ev.data.type === 'mb:error') {
        settled = true;
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
        reject(new Error(ev.data.message ?? '수집 시작 실패'));
      }
    };
    const timer = setTimeout(() => {
      if (settled) return;
      window.removeEventListener('message', onMsg);
      reject(new Error('유저스크립트 응답이 없습니다. 새로고침 후 다시 시도해주세요.'));
    }, 5000);
    window.addEventListener('message', onMsg);

    window.postMessage(
      { source: APP, type: 'mb:collect', bank, accessToken, refreshToken, months, returnUrl: location.href },
      location.origin,
    );
  });
}

export function CollectButton({
  bank,
  months,
}: {
  bank: 'woori' | 'shinhan' | 'naverpay';
  months: { year: number; month: number }[];
}) {
  const us = useUserscript();
  const [action, setAction] = useState<ActionStatus>({ kind: 'idle' });
  const meta = BANK_META[bank] ?? { label: bank, color: '#fff', bg: '#333' };

  const handle = async () => {
    if (!detectInstalled() && us !== 'ready') {
      return;
    }

    const supabase = createSupabaseBrowser();
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session) {
      setAction({ kind: 'error', message: '로그인 세션 없음. 다시 로그인해주세요.' });
      return;
    }

    setAction({ kind: 'running' });

    try {
      // 모든 달을 한 번에 전달 — 탭 하나만 열고 달별로 순차 조회
      await startCollection(bank, session.access_token, session.refresh_token, months);
      setAction({ kind: 'done', total: months.length });
    } catch (e) {
      setAction({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  /* ── 액션 진행 상태가 우선 ── */
  if (action.kind === 'running') {
    return (
      <div style={wrap}>
        <button disabled style={{ ...btn, background: meta.bg, color: meta.color, opacity: 0.8 }}>
          <Spinner light />
          수집 시작 중…
        </button>
        <span style={hint}>은행 탭에서 자동 수집됩니다</span>
      </div>
    );
  }

  if (action.kind === 'done') {
    return (
      <div style={wrap}>
        <button
          onClick={() => setAction({ kind: 'idle' })}
          style={{ ...btn, background: '#16a34a', color: '#fff' }}
        >
          ✓ {action.total}개월 수집 시작됨
        </button>
        <span style={hint}>클릭하여 초기화</span>
      </div>
    );
  }

  if (action.kind === 'error') {
    return (
      <div style={wrap}>
        <button onClick={handle} style={{ ...btn, background: '#dc2626', color: '#fff' }}>
          다시 시도 ({meta.label})
        </button>
        <span style={{ ...hint, color: '#dc2626' }}>{action.message}</span>
      </div>
    );
  }

  /* ── 액션 idle → 유저스크립트 설치 상태에 따라 ── */
  if (us === 'detecting') {
    return (
      <div style={wrap}>
        <button disabled style={{ ...btn, background: '#e5e7eb', color: '#9ca3af' }}>
          <Spinner /> 유저스크립트 확인 중…
        </button>
      </div>
    );
  }

  if (us === 'no_userscript') {
    return (
      <div style={wrap}>
        <a href={INSTALL_URL} style={{ ...btn, background: '#f3f4f6', color: '#374151', textDecoration: 'none' }}>
          {meta.label} 수집
        </a>
        <span style={hint}>유저스크립트 설치 필요 (클릭하여 설치)</span>
      </div>
    );
  }

  // ready
  return (
    <div style={wrap}>
      <button onClick={handle} style={{ ...btn, background: meta.bg, color: meta.color }}>
        {meta.label} 수집
        {months.length > 1 && (
          <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.85 }}>
            ({months.length}개월)
          </span>
        )}
      </button>
    </div>
  );
}

function Spinner({ light }: { light?: boolean }) {
  return (
    <span style={{
      display: 'inline-block',
      width: 12, height: 12,
      border: `2px solid ${light ? 'rgba(255,255,255,0.4)' : '#d1d5db'}`,
      borderTopColor: light ? '#fff' : '#6b7280',
      borderRadius: '50%',
      animation: 'spin 0.7s linear infinite',
      marginRight: 6,
      verticalAlign: 'middle',
    }} />
  );
}

const btn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  padding: '9px 18px',
  borderRadius: 8,
  border: 'none',
  fontSize: 14,
  fontWeight: 600,
  cursor: 'pointer',
  transition: 'opacity 0.15s',
  whiteSpace: 'nowrap',
  letterSpacing: '-0.01em',
};
const wrap: React.CSSProperties = { display: 'flex', flexDirection: 'column', gap: 4 };
const hint: React.CSSProperties = { fontSize: 11, color: '#9ca3af', paddingLeft: 4 };
