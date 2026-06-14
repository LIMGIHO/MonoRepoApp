'use client';

import { useState } from 'react';
import {
  INSTALL_URL,
  TAMPERMONKEY_URL,
  TAMPERMONKEY_SETTINGS_URL,
  LATEST_USERSCRIPT_VERSION,
  getInstalledVersion,
  isUserscriptOutdated,
  getChangesSince,
  markUserscriptUpdating,
  useReloadAfterUpdate,
  useUserscript,
  type ChangelogEntry,
} from '@/lib/use-userscript';

// 로그인 화면에서 유저스크립트 설치를 유도하는 카드.
// - 미설치: ① Tampermonkey 설치(Chrome에 추가) → ② 사용자 스크립트 허용 → ③ 수집 스크립트 설치
//           각 단계에 SVG 목업 일러스트로 누를 버튼을 강조.
// - 설치됨: 초록색 확인 표시
// - 확인 중: 옅은 안내
export function UserscriptInstall({ compact = false }: { compact?: boolean } = {}) {
  const status = useUserscript();
  // 설치/업데이트 후 탭으로 돌아오면 1회 자동 새로고침 → 설치 버전 갱신.
  useReloadAfterUpdate();

  if (status === 'ready') {
    const installedVersion = getInstalledVersion();
    const outdated = isUserscriptOutdated(installedVersion);
    const changes = getChangesSince(installedVersion);

    // 수집 화면용 한 줄 바
    if (compact) {
      return (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
            padding: '8px 12px',
            borderRadius: 10,
            border: `1px solid ${outdated ? '#fcd34d' : '#bbf7d0'}`,
            background: outdated ? '#fffbeb' : '#f0fdf4',
          }}
        >
          <span style={{ fontSize: 12.5, fontWeight: 700, color: outdated ? '#92400e' : '#166534' }}>
            {outdated
              ? `⚠ 수집 도구 새 버전 v${LATEST_USERSCRIPT_VERSION} 있음 (현재 v${installedVersion})`
              : `✓ 수집 도구 설치됨${installedVersion ? ` (v${installedVersion})` : ''}`}
          </span>
          {outdated ? (
            <a
              href={INSTALL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={markUserscriptUpdating}
              style={pillBtnWarn}
              title="Tampermonkey 설치 창에서 새 버전을 설치하면, 돌아올 때 자동 새로고침됩니다"
            >
              🔄 업데이트
            </a>
          ) : (
            // 최신일 땐 강요하지 않음 — 문제 발생 시를 위한 작은 복구 링크만
            <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer" onClick={markUserscriptUpdating} style={subtleLink} title="수집이 안 될 때만 다시 설치하세요">
              다시 설치
            </a>
          )}

          {/* 업데이트 시 변경내역 — 한 줄 바가 길어지지 않게 접힘으로 */}
          {outdated && changes.length > 0 && (
            <details style={{ width: '100%', marginTop: 2 }}>
              <summary style={summaryWarn}>이번 업데이트 내용 보기</summary>
              <ChangeNotes entries={changes} />
            </details>
          )}
        </div>
      );
    }

    // 로그인 화면용 카드
    return (
      <div
        style={{
          ...card,
          border: `1px solid ${outdated ? '#fcd34d' : '#bbf7d0'}`,
          background: outdated ? '#fffbeb' : '#f0fdf4',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span aria-hidden style={{ ...iconBox, background: outdated ? '#fef3c7' : '#dcfce7' }}>
            {outdated ? '⚠' : '✓'}
          </span>
          <div style={{ minWidth: 0, flex: 1 }}>
            <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: outdated ? '#92400e' : '#166534' }}>
              {outdated
                ? `수집 도구 업데이트가 필요합니다 (v${installedVersion} → v${LATEST_USERSCRIPT_VERSION})`
                : `수집 도구가 설치되어 있습니다${installedVersion ? ` (v${installedVersion})` : ''}`}
            </p>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: outdated ? '#a16207' : '#15803d', lineHeight: 1.5 }}>
              {outdated
                ? '아래 버튼으로 새 버전을 설치하세요.'
                : '로그인 후 바로 거래내역을 수집할 수 있어요.'}
            </p>
          </div>
        </div>

        {outdated ? (
          <>
            {/* 구버전일 때만 큰 업데이트 버튼 + 안내 */}
            <a
              href={INSTALL_URL}
              target="_blank"
              rel="noopener noreferrer"
              onClick={markUserscriptUpdating}
              style={{ ...primaryBtn, marginTop: 10, justifyContent: 'center', background: '#d97706', border: '1px solid #d97706' }}
              title="새 버전으로 업데이트합니다"
            >
              🔄 수집 도구 업데이트
            </a>
            <p style={{ margin: '6px 0 0', fontSize: 11, color: '#a16207', lineHeight: 1.5 }}>
              버튼을 누르면 Tampermonkey 설치 창이 열립니다. <b>「설치」</b> 후 이 탭으로 돌아오면 <b>자동으로 새로고침</b>됩니다.
            </p>

            {/* 이번 업데이트 내용 */}
            {changes.length > 0 && (
              <div style={changeBox}>
                <p style={{ margin: 0, fontSize: 11.5, fontWeight: 700, color: '#92400e' }}>이번 업데이트 내용</p>
                <ChangeNotes entries={changes} />
              </div>
            )}
          </>
        ) : (
          // 최신일 땐 강요하지 않음 — 문제 발생 시를 위한 작은 복구 링크만
          <p style={{ margin: '8px 0 0', fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>
            수집이 안 되나요?{' '}
            <a href={INSTALL_URL} target="_blank" rel="noopener noreferrer" onClick={markUserscriptUpdating} style={subtleLink}>
              다시 설치
            </a>
          </p>
        )}

        <ScopeNote />
      </div>
    );
  }

  if (status === 'detecting') {
    return (
      <div style={compact ? { padding: '8px 12px', fontSize: 12.5, color: '#94a3b8' } : card}>
        <p style={{ margin: 0, fontSize: 13, color: '#94a3b8' }}>수집 도구 확인 중…</p>
      </div>
    );
  }

  // no_userscript
  const siteOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: compact ? 10 : 14 }}>
        <span aria-hidden style={{ ...iconBox, background: '#fef9c3' }}>⚙️</span>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 13.5, fontWeight: 700, color: '#0f172a' }}>
            수집 도구 설치 (최초 1회 · 약 1분)
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>
            <b style={{ color: '#334155' }}>Tampermonkey(틀)</b> + <b style={{ color: '#334155' }}>MoneyBook 수집 스크립트(내용물)</b>가 모두 필요합니다.
            탬퍼몽키만 있으면 아직 안 되고, 아래 ②③까지 마쳐야 합니다.
          </p>
        </div>
      </div>

      {!compact && <ScopeNote />}

      <div style={{ display: 'grid', gap: 10, marginTop: 12 }}>
        {/* ① Tampermonkey 설치 */}
        <div style={stepCard}>
          <div style={stepHead}>
            <span style={stepNum}>1</span>
            <p style={stepTitle}>Tampermonkey 설치</p>
          </div>
          <p style={stepDesc}>
            아래 버튼을 누르면 <b>Chrome 웹스토어</b>가 새 탭으로 열립니다. 오른쪽 위 파란{' '}
            <b style={hl}>「Chrome에 추가」</b> → 팝업의 <b style={hl}>「확장 프로그램 추가」</b>를 누르세요.
          </p>
          {!compact && <AddToChromeSvg />}
          <a href={TAMPERMONKEY_URL} target="_blank" rel="noopener noreferrer" style={{ ...primaryBtn, marginTop: 8 }}>
            🧩 Tampermonkey를 Chrome에 추가
          </a>
        </div>

        {/* ② 사용자 스크립트 허용 */}
        <div style={stepCard}>
          <div style={stepHead}>
            <span style={stepNum}>2</span>
            <p style={stepTitle}>사용자 스크립트 허용</p>
          </div>
          <p style={stepDesc}>
            아래 주소를 <b style={hl}>복사</b>해 주소창에 붙여넣으면 Tampermonkey 설정 페이지로 바로 이동합니다.
            거기서 <b style={hl}>「사용자 스크립트 허용」</b> 토글을 켜세요.
            <br />
            <span style={{ color: '#94a3b8' }}>
              ※ chrome:// 주소는 보안상 클릭 이동이 막혀 있어 <b>복사 → 붙여넣기</b>만 됩니다.
              토글이 안 보이면 오른쪽 위 <b>「개발자 모드」</b>를 먼저 켜세요. (Chrome MV3 필수)
            </span>
          </p>
          <CopyRow value={TAMPERMONKEY_SETTINGS_URL} />
          {!compact && <AllowToggleSvg />}
        </div>

        {/* ③ 수집 스크립트 설치 */}
        <div style={stepCard}>
          <div style={stepHead}>
            <span style={stepNum}>3</span>
            <p style={stepTitle}>수집 스크립트 설치</p>
          </div>
          <p style={stepDesc}>
            아래 버튼을 누르면 Tampermonkey <b>설치 화면</b>이 열립니다. <b style={hl}>「설치」</b>를 누른 뒤
            이 페이지로 돌아와 <b>새로고침</b>하면 완료됩니다.
          </p>
          {!compact && <InstallDialogSvg />}
          <a
            href={INSTALL_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={markUserscriptUpdating}
            style={{ ...primaryBtn, marginTop: 8, background: '#0a7d3c', borderColor: '#0a7d3c' }}
          >
            📥 MoneyBook 수집 스크립트 설치
          </a>
        </div>
      </div>

      {/* 트러블슈팅 */}
      <div style={troubleBox}>
        <p style={{ margin: 0, fontSize: 11.5, fontWeight: 700, color: '#92400e' }}>
          이미 다 설치했는데 계속 이 화면이 보이나요?
        </p>
        <ul style={{ margin: '6px 0 0', paddingLeft: 16, fontSize: 11.5, color: '#a16207', lineHeight: 1.7 }}>
          <li>MoneyBook 정식 주소로 접속했는지 확인{siteOrigin && <> (현재 주소: <code style={codeChip}>{siteOrigin}</code>)</>}</li>
          <li>Tampermonkey 대시보드에 <b>「MoneyBook 수집기」</b>가 있고 <b>켜져</b> 있는지 확인</li>
          <li>②번 <b>「사용자 스크립트 허용」</b> 토글이 켜져 있는지 확인 → 이 페이지 <b>새로고침</b></li>
        </ul>
      </div>
    </div>
  );
}

// ── 업데이트 변경내역 ─────────────────────────────────────────
// 설치 버전 → 최신 버전 사이의 변경내역을 버전별로 표시.
function ChangeNotes({ entries }: { entries: ChangelogEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <div style={{ marginTop: 6 }}>
      {entries.map((e) => (
        <div key={e.version} style={{ marginTop: 6 }}>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 700, color: '#92400e' }}>
            v{e.version} <span style={{ color: '#b45309', fontWeight: 400 }}>· {e.date}</span>
          </p>
          <ul style={{ margin: '3px 0 0', paddingLeft: 16, fontSize: 11.5, color: '#a16207', lineHeight: 1.6 }}>
            {e.notes.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

// ── 지원 범위 안내(로그인 화면 전용) ───────────────────────────
// 현재 지원 브라우저/은행을 한 줄로 명시 — 사용자 기대치 조정용.
function ScopeNote() {
  return (
    <p style={scopeNote}>
      ⓘ 현재 <b style={{ color: '#0f172a' }}>Chrome 브라우저</b>에서만 동작하며,{' '}
      <b style={{ color: '#0f172a' }}>우리은행 · 신한은행 · 네이버페이</b> 거래내역만 수집할 수 있어요.
    </p>
  );
}

// ── 복사 전용 주소 행 ─────────────────────────────────────────
// chrome:// 주소는 웹페이지에서 클릭 이동이 불가하므로 복사 → 붙여넣기 용도.
function CopyRow({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // clipboard API 차단 환경 폴백 — 선택만 시켜 사용자가 직접 복사
      const sel = window.getSelection();
      const range = document.createRange();
      const el = document.getElementById('mb-copy-target');
      if (el && sel) {
        range.selectNodeContents(el);
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div style={copyRow}>
      <code id="mb-copy-target" style={copyInput}>{value}</code>
      <button type="button" onClick={handleCopy} style={copyBtn}>
        {copied ? '복사됨!' : '복사'}
      </button>
    </div>
  );
}

// ── SVG 목업 일러스트 ─────────────────────────────────────────
// 실제 캡처 대신, 누를 위치를 정확히 강조한 가벼운 목업.

/** ① 웹스토어의 파란 "Chrome에 추가" 버튼 강조 */
function AddToChromeSvg() {
  return (
    <svg role="img" aria-label="Chrome에 추가 버튼 위치" viewBox="0 0 360 96" style={svgBox}>
      <rect x="6" y="8" width="348" height="80" rx="10" fill="#fff" stroke="#e5e7eb" />
      <text x="20" y="26" fontSize="9" fill="#9ca3af">chrome 웹스토어</text>
      <rect x="20" y="36" width="30" height="30" rx="7" fill="#27272a" />
      <text x="35" y="56" fontSize="15" fill="#fbbf24" textAnchor="middle" fontWeight="700">T</text>
      <text x="60" y="48" fontSize="13" fill="#111827" fontWeight="700">Tampermonkey</text>
      <text x="60" y="64" fontSize="10" fill="#9ca3af">★ 4.8 · 확장 프로그램</text>
      {/* 파란 버튼 */}
      <rect x="232" y="38" width="108" height="30" rx="15" fill="#1a73e8" />
      <text x="286" y="58" fontSize="12.5" fill="#fff" textAnchor="middle" fontWeight="700">Chrome에 추가</text>
      {/* 강조 링 + 화살표 */}
      <rect x="226" y="32" width="120" height="42" rx="21" fill="none" stroke="#f97316" strokeWidth="2.5" strokeDasharray="5 4" />
      <path d="M250 90 q20 -6 30 -16" fill="none" stroke="#f97316" strokeWidth="2.5" />
      <path d="M280 74 l3 8 l-9 -2 z" fill="#f97316" />
      <text x="150" y="86" fontSize="11" fill="#ea580c" fontWeight="700">여기를 클릭 →</text>
    </svg>
  );
}

/** ② 확장 상세의 "사용자 스크립트 허용" 토글 강조 */
function AllowToggleSvg() {
  return (
    <svg role="img" aria-label="사용자 스크립트 허용 토글 위치" viewBox="0 0 360 84" style={svgBox}>
      <rect x="6" y="8" width="348" height="68" rx="10" fill="#fff" stroke="#e5e7eb" />
      <text x="22" y="38" fontSize="12.5" fill="#111827" fontWeight="700">사용자 스크립트 허용</text>
      <text x="22" y="56" fontSize="10" fill="#9ca3af">Allow user scripts</text>
      {/* 토글 ON */}
      <rect x="286" y="30" width="48" height="24" rx="12" fill="#22c55e" />
      <circle cx="322" cy="42" r="9" fill="#fff" />
      {/* 강조 링 + 라벨 */}
      <rect x="280" y="24" width="60" height="36" rx="18" fill="none" stroke="#f97316" strokeWidth="2.5" strokeDasharray="5 4" />
      <text x="150" y="46" fontSize="11" fill="#ea580c" fontWeight="700">토글을 켜기 →</text>
    </svg>
  );
}

/** ③ Tampermonkey 설치 다이얼로그의 "설치" 버튼 강조 */
function InstallDialogSvg() {
  return (
    <svg role="img" aria-label="Tampermonkey 설치 버튼 위치" viewBox="0 0 360 100" style={svgBox}>
      <rect x="40" y="8" width="280" height="84" rx="10" fill="#fff" stroke="#e5e7eb" />
      <rect x="40" y="8" width="280" height="26" rx="10" fill="#f8fafc" />
      <text x="54" y="25" fontSize="11" fill="#475569" fontWeight="700">Tampermonkey · 새 사용자 스크립트</text>
      <text x="54" y="52" fontSize="12.5" fill="#111827" fontWeight="700">MoneyBook 수집기</text>
      <text x="54" y="68" fontSize="10" fill="#9ca3af">moneybook.app · 0.0.1</text>
      {/* 설치 버튼(초록) */}
      <rect x="232" y="56" width="74" height="26" rx="7" fill="#0a7d3c" />
      <text x="269" y="73" fontSize="12" fill="#fff" textAnchor="middle" fontWeight="700">설치</text>
      {/* 강조 링 + 화살표 */}
      <rect x="226" y="50" width="86" height="38" rx="10" fill="none" stroke="#f97316" strokeWidth="2.5" strokeDasharray="5 4" />
      <text x="120" y="74" fontSize="11" fill="#ea580c" fontWeight="700">「설치」 클릭 →</text>
    </svg>
  );
}

// ── 스타일 ──
const card: React.CSSProperties = {
  padding: '14px 14px',
  background: 'rgba(255,255,255,0.7)',
  border: '1px solid rgba(226, 232, 240, 0.9)',
  borderRadius: 12,
  backdropFilter: 'blur(2px)',
};
const iconBox: React.CSSProperties = {
  width: 28,
  height: 28,
  display: 'grid',
  placeItems: 'center',
  fontSize: 15,
  borderRadius: 8,
  flexShrink: 0,
};
const stepCard: React.CSSProperties = {
  padding: '10px 12px',
  background: '#fff',
  border: '1px solid #eef2f6',
  borderRadius: 10,
};
const stepHead: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  marginBottom: 6,
};
const stepNum: React.CSSProperties = {
  width: 20,
  height: 20,
  display: 'grid',
  placeItems: 'center',
  fontSize: 11,
  fontWeight: 700,
  color: '#0a7d3c',
  background: '#dcfce7',
  borderRadius: 999,
  flexShrink: 0,
};
const stepTitle: React.CSSProperties = { margin: 0, fontSize: 13, fontWeight: 700, color: '#0f172a' };
const stepDesc: React.CSSProperties = { margin: '0 0 8px', fontSize: 12, color: '#475569', lineHeight: 1.6 };
const hl: React.CSSProperties = { color: '#0f172a' };
const codeChip: React.CSSProperties = {
  padding: '1px 6px',
  fontSize: 11.5,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  background: '#f1f5f9',
  border: '1px solid #e2e8f0',
  borderRadius: 6,
  color: '#0f172a',
};
const copyRow: React.CSSProperties = {
  display: 'flex',
  alignItems: 'stretch',
  gap: 6,
  margin: '0 0 8px',
};
const copyInput: React.CSSProperties = {
  flex: 1,
  minWidth: 0,
  padding: '7px 10px',
  fontSize: 11.5,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  background: '#f1f5f9',
  border: '1px solid #e2e8f0',
  borderRadius: 7,
  color: '#0f172a',
  whiteSpace: 'nowrap',
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  display: 'flex',
  alignItems: 'center',
};
const copyBtn: React.CSSProperties = {
  flexShrink: 0,
  padding: '7px 14px',
  fontSize: 12,
  fontWeight: 700,
  color: '#fff',
  background: '#475569',
  border: '1px solid #475569',
  borderRadius: 7,
  cursor: 'pointer',
};
const svgBox: React.CSSProperties = {
  width: '100%',
  height: 'auto',
  display: 'block',
  borderRadius: 8,
  background: '#f8fafc',
  border: '1px solid #eef2f6',
};
const primaryBtn: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 6,
  padding: '8px 14px',
  fontSize: 13,
  fontWeight: 700,
  color: '#fff',
  background: '#2563eb',
  border: '1px solid #2563eb',
  borderRadius: 8,
  textDecoration: 'none',
};
const pillBtnOk: React.CSSProperties = {
  flexShrink: 0,
  padding: '4px 12px',
  fontSize: 11.5,
  fontWeight: 700,
  color: '#15803d',
  background: '#fff',
  border: '1px solid #86efac',
  borderRadius: 999,
  textDecoration: 'none',
  whiteSpace: 'nowrap',
};
const pillBtnWarn: React.CSSProperties = {
  ...pillBtnOk,
  color: '#fff',
  background: '#d97706',
  border: '1px solid #d97706',
};
const subtleLink: React.CSSProperties = {
  fontSize: 11,
  color: '#9ca3af',
  textDecoration: 'underline',
  whiteSpace: 'nowrap',
};
const troubleBox: React.CSSProperties = {
  marginTop: 12,
  padding: '10px 12px',
  background: '#fffbeb',
  border: '1px solid #fde68a',
  borderRadius: 10,
};
const scopeNote: React.CSSProperties = {
  margin: '10px 0 0',
  padding: '7px 10px',
  fontSize: 11.5,
  lineHeight: 1.55,
  color: '#475569',
  background: '#f1f5f9',
  border: '1px solid #e2e8f0',
  borderRadius: 8,
};
const summaryWarn: React.CSSProperties = {
  fontSize: 11.5,
  fontWeight: 600,
  color: '#92400e',
  cursor: 'pointer',
};
const changeBox: React.CSSProperties = {
  marginTop: 8,
  padding: '8px 10px',
  background: '#fff',
  border: '1px solid #fde68a',
  borderRadius: 8,
};
