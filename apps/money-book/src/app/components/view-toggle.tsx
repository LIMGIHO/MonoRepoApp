'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

const VIEW_MODE_KEY = 'mb_view_mode';

/**
 * 헤더 우측 — 내 데이터 / 공유 보기 토글
 * - 선택값은 localStorage에 캐싱, 마운트 시 URL에 자동 반영
 * - sharedOwners가 없으면 렌더링하지 않음
 */
export function ViewToggle({
  viewMode,
  sharedOwners,
  basePath,
  currentParams,
}: {
  viewMode: 'own' | 'shared';
  sharedOwners: { id: string; email: string }[];
  /** 현재 페이지 경로 (e.g. "/transactions", "/dashboard") */
  basePath: string;
  /** 현재 URL 파라미터 문자열 (view 제외한 나머지, e.g. "month=2026-06&bank=woori") */
  currentParams: string;
}) {
  const router = useRouter();

  const buildUrl = (mode: 'own' | 'shared') => {
    const params = new URLSearchParams(currentParams);
    if (mode === 'shared') params.set('view', 'shared');
    else params.delete('view');
    const qs = params.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  // 마운트 시: 캐시가 없거나 'shared'이면 공유 보기로 자동 전환
  // (명시적으로 'own'을 선택한 경우만 내 데이터 유지)
  useEffect(() => {
    if (sharedOwners.length === 0) return;
    try {
      const saved = localStorage.getItem(VIEW_MODE_KEY);
      if (saved !== 'own' && viewMode === 'own') {
        router.replace(buildUrl('shared'));
      }
    } catch { /* ignore */ }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const switchView = (mode: 'own' | 'shared') => {
    try { localStorage.setItem(VIEW_MODE_KEY, mode); } catch { /* ignore */ }
    router.push(buildUrl(mode));
  };

  if (sharedOwners.length === 0) return null;

  return (
    <div style={{
      display: 'flex',
      border: '1px solid rgba(255,255,255,0.18)',
      borderRadius: 8,
      overflow: 'hidden',
    }}>
      {(['own', 'shared'] as const).map((mode) => (
        <button
          key={mode}
          onClick={() => switchView(mode)}
          style={{
            padding: '5px 13px',
            fontSize: 12,
            fontWeight: 600,
            border: 'none',
            cursor: 'pointer',
            background: viewMode === mode
              ? 'rgba(255,255,255,0.15)'
              : 'transparent',
            color: viewMode === mode ? '#f1f5f9' : '#94a3b8',
            transition: 'background 0.15s, color 0.15s',
            whiteSpace: 'nowrap',
          }}
        >
          {mode === 'own' ? '내 데이터' : '공유 보기'}
        </button>
      ))}
    </div>
  );
}
