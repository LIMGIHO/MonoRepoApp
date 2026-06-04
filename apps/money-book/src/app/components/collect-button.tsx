'use client';

import { useEffect, useState } from 'react';
import { createSupabaseBrowser } from '@/lib/supabase/client';

interface ChromeRuntime {
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback?: (response: unknown) => void,
  ) => void;
  lastError?: { message?: string };
}
function getChromeRuntime(): ChromeRuntime | null {
  const ext = (window as unknown as { chrome?: { runtime?: ChromeRuntime } })
    .chrome?.runtime;
  return ext && typeof ext.sendMessage === 'function' ? ext : null;
}

const EXT_ID = process.env.NEXT_PUBLIC_EXTENSION_ID ?? '';

type Status =
  | { kind: 'idle' }
  | { kind: 'detecting' }
  | { kind: 'ready' }
  | { kind: 'no_extension' }
  | { kind: 'running' }   // 수집 시작 요청 중
  | { kind: 'done'; total: number }
  | { kind: 'error'; message: string };

const BANK_META: Record<string, { label: string; color: string; bg: string }> = {
  woori:    { label: '우리은행',   color: '#fff', bg: '#004A97' },
  shinhan:  { label: '신한은행',   color: '#fff', bg: '#0046FF' },
  naverpay: { label: '네이버페이', color: '#fff', bg: '#03C75A' },
};

function startCollection(
  rt: ChromeRuntime,
  msgType: string,
  accessToken: string,
  refreshToken: string,
  months: { year: number; month: number }[],
): Promise<void> {
  return new Promise((resolve, reject) => {
    rt.sendMessage(
      EXT_ID,
      { type: msgType, accessToken, refreshToken, months },
      (res) => {
        if (rt.lastError) { reject(new Error(rt.lastError.message ?? '확장 통신 실패')); return; }
        const r = res as { type: 'STARTED' } | { type: 'ERROR'; message: string } | undefined;
        if (!r) { reject(new Error('응답이 없습니다.')); return; }
        if (r.type === 'STARTED') resolve();
        else reject(new Error((r as { type: 'ERROR'; message: string }).message));
      },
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
  const [status, setStatus] = useState<Status>({ kind: 'detecting' });
  const meta = BANK_META[bank] ?? { label: bank, color: '#fff', bg: '#333' };

  useEffect(() => {
    setStatus({ kind: 'detecting' });
    if (!EXT_ID) { setStatus({ kind: 'no_extension' }); return; }
    const chromeRt = getChromeRuntime();
    if (!chromeRt) { setStatus({ kind: 'no_extension' }); return; }

    let settled = false;
    const settle = (next: Status) => { if (settled) return; settled = true; setStatus(next); };
    const timer = setTimeout(() => settle({ kind: 'no_extension' }), 4000);
    const rt = chromeRt;
    try {
      rt.sendMessage(EXT_ID, { type: 'EXT_PING' }, (res) => {
        clearTimeout(timer);
        if (rt.lastError) { settle({ kind: 'no_extension' }); return; }
        const r = res as { type?: string } | undefined;
        if (r?.type === 'EXT_PONG') settle({ kind: 'ready' });
        else settle({ kind: 'no_extension' });
      });
    } catch { clearTimeout(timer); settle({ kind: 'no_extension' }); }
    return () => { clearTimeout(timer); };
  }, [bank]);

  const handle = async () => {
    const chromeRt = getChromeRuntime();
    if (!chromeRt) { setStatus({ kind: 'no_extension' }); return; }
    const rt = chromeRt;

    const supabase = createSupabaseBrowser();
    const { data: { session }, error: sessionError } = await supabase.auth.getSession();
    if (sessionError || !session) {
      setStatus({ kind: 'error', message: '로그인 세션 없음. 다시 로그인해주세요.' });
      return;
    }

    const msgType =
      bank === 'woori'
        ? 'START_WOORI_COLLECTION'
        : bank === 'shinhan'
          ? 'START_SHINHAN_COLLECTION'
          : 'START_NAVERPAY_COLLECTION';

    setStatus({ kind: 'running' });

    try {
      // 모든 달을 한 번에 전달 — 탭 하나만 열고 달별로 순차 조회
      await startCollection(rt, msgType, session.access_token, session.refresh_token, months);
      setStatus({ kind: 'done', total: months.length });
    } catch (e) {
      setStatus({ kind: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  };

  /* ── 상태별 렌더링 ── */
  if (status.kind === 'detecting') {
    return (
      <div style={wrap}>
        <button disabled style={{ ...btn, background: '#e5e7eb', color: '#9ca3af' }}>
          <Spinner /> 확장 확인 중…
        </button>
      </div>
    );
  }

  if (status.kind === 'no_extension') {
    return (
      <div style={wrap}>
        <button disabled style={{ ...btn, background: '#f3f4f6', color: '#9ca3af', cursor: 'not-allowed' }}>
          {meta.label} 수집
        </button>
        <span style={hint}>확장 프로그램 필요</span>
      </div>
    );
  }

  if (status.kind === 'running') {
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

  if (status.kind === 'done') {
    return (
      <div style={wrap}>
        <button
          onClick={() => setStatus({ kind: 'ready' })}
          style={{ ...btn, background: '#16a34a', color: '#fff' }}
        >
          ✓ {status.total}개월 수집 시작됨
        </button>
        <span style={hint}>클릭하여 초기화</span>
      </div>
    );
  }

  if (status.kind === 'error') {
    return (
      <div style={wrap}>
        <button onClick={handle} style={{ ...btn, background: '#dc2626', color: '#fff' }}>
          다시 시도 ({meta.label})
        </button>
        <span style={{ ...hint, color: '#dc2626' }}>{status.message}</span>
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
