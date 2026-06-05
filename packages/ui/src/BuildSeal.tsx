'use client';

import { useEffect, useState } from 'react';

import { createBuildSealDetails } from './buildSealDetails';

/**
 * BuildSeal — 좌측 하단 고정 배지
 *
 * 기본: 작은 뱃지 (저자 이니셜 + 버전)
 * hover: 전체 정보 (저자 / BUILD SEAL / 버전 / 방문자)
 *
 * 사용법:
 *   <BuildSeal version="1.0.0" author="Giho" buildDate="2026-06-03" />
 *
 * visitEndpoint: POST 요청으로 { total, today } 를 반환하는 API (선택)
 *   없으면 방문자 카운터 미표시
 */

interface VisitCount {
  total: number;
  today: number;
}

interface BuildSealProps {
  version: string;
  author: string;
  buildDate: string;
  visitEndpoint?: string; // e.g. "/api/visit"
}

export function BuildSeal({ version, author, buildDate, visitEndpoint }: BuildSealProps) {
  const [visits, setVisits] = useState<VisitCount | null>(null);
  const [hovered, setHovered] = useState(false);
  const details = createBuildSealDetails({ version, author, buildDate });

  useEffect(() => {
    if (!visitEndpoint) return;

    const todayKey = `bs_visited_${author}_${new Date().toISOString().slice(0, 10)}`;
    const cached = localStorage.getItem(todayKey);
    if (cached) {
      try { setVisits(JSON.parse(cached)); } catch { /* ignore */ }
      return;
    }

    fetch(visitEndpoint, { method: 'POST' })
      .then((r) => r.json())
      .then((data: VisitCount) => {
        setVisits(data);
        localStorage.setItem(todayKey, JSON.stringify(data));
      })
      .catch(() => { /* 실패 시 미표시 */ });
  }, [visitEndpoint, author]);

  return (
    <>
      <style>{`
        @keyframes bs-fadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to   { opacity: 1; transform: translateY(0); }
        }
      `}</style>

      <div
        aria-hidden
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        title={details.title}
        style={{
          position: 'fixed',
          bottom: 12,
          left: 12,
          zIndex: 9999,
          userSelect: 'none',
          cursor: 'default',
        }}
      >
        {/* ── 확장 패널 (hover 시) ── */}
        {hovered && (
          <div
            style={{
              position: 'absolute',
              bottom: 'calc(100% + 6px)',
              left: 0,
              fontFamily: 'ui-monospace, "SFMono-Regular", Consolas, monospace',
              textAlign: 'center',
              lineHeight: 1.4,
              padding: '8px 12px',
              borderRadius: 10,
              border: '1px solid rgba(100,116,139,0.3)',
              background: 'rgba(255,255,255,0.92)',
              backdropFilter: 'blur(8px)',
              WebkitBackdropFilter: 'blur(8px)',
              boxShadow: '0 4px 16px rgba(0,0,0,0.10)',
              whiteSpace: 'nowrap',
              animation: 'bs-fadeIn 0.15s ease',
              pointerEvents: 'none',
            }}
          >
            {/* 저자 */}
            <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.04em', color: '#0f766e' }}>
              {details.detailLines[0]}
            </div>
            {/* BUILD SEAL */}
            <div style={{ fontSize: 8, letterSpacing: '0.25em', color: '#94a3b8', marginTop: 2 }}>
              BUILD SEAL
            </div>
            {/* 버전 */}
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 3, fontVariantNumeric: 'tabular-nums' }}>
              {details.detailLines[2]}
            </div>
            {/* 빌드 날짜 */}
            <div style={{ fontSize: 9, color: '#cbd5e1', marginTop: 1 }}>
              {buildDate && details.detailLines[3]}
            </div>
            {/* 방문자 */}
            {visits && (
              <>
                <div style={{
                  fontSize: 10,
                  color: '#94a3b8',
                  marginTop: 6,
                  paddingTop: 6,
                  borderTop: '1px solid rgba(203,213,225,0.5)',
                  fontVariantNumeric: 'tabular-nums',
                }}>
                  👁 {visits.total.toLocaleString('ko-KR')}
                </div>
                <div style={{ fontSize: 10, color: '#94a3b8', fontVariantNumeric: 'tabular-nums' }}>
                  오늘 {visits.today.toLocaleString('ko-KR')}
                </div>
              </>
            )}
          </div>
        )}

        {/* ── 항상 보이는 뱃지 ── */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 8px 3px 4px',
            borderRadius: 20,
            border: '1px solid rgba(100,116,139,0.25)',
            background: hovered
              ? 'rgba(255,255,255,0.85)'
              : 'rgba(255,255,255,0.55)',
            backdropFilter: 'blur(4px)',
            WebkitBackdropFilter: 'blur(4px)',
            boxShadow: hovered ? '0 2px 8px rgba(0,0,0,0.08)' : 'none',
            transition: 'background 0.2s, box-shadow 0.2s',
          }}
        >
          {/* 이니셜 아바타 */}
          <div style={{
            width: 18,
            height: 18,
            borderRadius: '50%',
            background: '#0f766e',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 10,
            fontWeight: 700,
            color: '#fff',
            fontFamily: 'ui-monospace, monospace',
            flexShrink: 0,
          }}>
            {details.initial}
          </div>
          {/* 버전 */}
          <span style={{
            fontSize: 10,
            color: '#64748b',
            fontFamily: 'ui-monospace, monospace',
            fontVariantNumeric: 'tabular-nums',
          }}>
            {details.displayVersion}
          </span>
        </div>
      </div>
    </>
  );
}
