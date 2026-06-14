'use client';

import { useState, useMemo, useEffect } from 'react';
import { CollectButton } from './collect-button';
import { CollectionCoverage } from './collection-coverage';
import { UserscriptInstall } from './userscript-install';

function toDateInputValue(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** from~to 사이의 월 목록 반환 */
function monthsInRange(from: Date, to: Date): { year: number; month: number }[] {
  const result: { year: number; month: number }[] = [];
  const cur = new Date(from.getFullYear(), from.getMonth(), 1);
  const end = new Date(to.getFullYear(), to.getMonth(), 1);
  while (cur <= end) {
    result.push({ year: cur.getFullYear(), month: cur.getMonth() + 1 });
    cur.setMonth(cur.getMonth() + 1);
  }
  return result;
}

/** "최근 N개월" 범위 — 이번 달 포함, 각 달을 1일~말일로 스냅 (Date 생성자가 음수 월을 안전 처리 → 오버플로 없음) */
function presetRange(monthsBack: number): { from: string; to: string } {
  const now = new Date();
  const from = new Date(now.getFullYear(), now.getMonth() - (monthsBack - 1), 1);
  const to   = new Date(now.getFullYear(), now.getMonth() + 1, 0); // 이번 달 말일
  return { from: toDateInputValue(from), to: toDateInputValue(to) };
}

/** 프리셋 버튼 정의 (이번 달 포함 최근 N개월) */
const PRESETS: { label: string; months: number }[] = [
  { label: '최근 1개월', months: 1 },
  { label: '3개월', months: 3 },
  { label: '6개월', months: 6 },
  { label: '12개월', months: 12 },
];

const STORAGE_KEY = 'mb_collect_range';

function loadSavedRange(): { from: string; to: string } | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { from?: string; to?: string };
    if (parsed.from && parsed.to) return { from: parsed.from, to: parsed.to };
  } catch { /* ignore */ }
  return null;
}

export function CollectSection() {
  const now = new Date();
  const defaultFrom = toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
  const defaultTo   = toDateInputValue(new Date(now.getFullYear(), now.getMonth() + 1, 0));

  // SSR/클라이언트 hydration 불일치 방지: 초기값은 항상 default, 마운트 후 localStorage 반영
  const [fromVal, setFromVal] = useState(defaultFrom);
  const [toVal,   setToVal]   = useState(defaultTo);

  useEffect(() => {
    const saved = loadSavedRange();
    if (saved) {
      setFromVal(saved.from);
      setToVal(saved.to);
    }
  }, []);

  // 날짜 변경 시 localStorage 저장
  const updateFrom = (v: string) => {
    setFromVal(v);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ from: v, to: toVal })); } catch { /* ignore */ }
  };
  const updateTo = (v: string) => {
    setToVal(v);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ from: fromVal, to: v })); } catch { /* ignore */ }
  };

  /** from·to 동시 갱신 + 저장 */
  const updateRange = (from: string, to: string) => {
    setFromVal(from);
    setToVal(to);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ from, to })); } catch { /* ignore */ }
  };

  const applyPreset = (monthsBack: number) => {
    const r = presetRange(monthsBack);
    updateRange(r.from, r.to);
  };

  /** 현재 범위가 어떤 프리셋과 일치하는지 (버튼 활성 표시용) */
  const activePreset = useMemo(() => {
    for (const p of PRESETS) {
      const r = presetRange(p.months);
      if (r.from === fromVal && r.to === toVal) return p.months;
    }
    return null;
  }, [fromVal, toVal]);

  const months = useMemo(() => {
    const f = new Date(fromVal);
    const t = new Date(toVal);
    if (isNaN(f.getTime()) || isNaN(t.getTime()) || f > t) return [];
    return monthsInRange(f, t);
  }, [fromVal, toVal]);

  const rangeLabel = useMemo(() => {
    if (months.length === 0) return null;
    if (months.length === 1) return `${months[0].year}년 ${months[0].month}월`;
    const first = months[0];
    const last  = months[months.length - 1];
    return `${first.year}년 ${first.month}월 ~ ${last.year}년 ${last.month}월 (${months.length}개월)`;
  }, [months]);

  return (
    <div style={{
      background: '#fff',
      border: '1px solid #e5e7eb',
      borderRadius: 12,
      padding: '16px 20px',
      display: 'flex',
      flexDirection: 'column',
      gap: 12,
    }}>
      {/* 수집 도구 상태/버전 체크 — 미설치면 설치 가이드, 구버전이면 업데이트 안내 */}
      <UserscriptInstall compact />

      {/* 날짜 범위 입력 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#374151', whiteSpace: 'nowrap' }}>
          수집 기간
        </span>

        <input
          type="date"
          value={fromVal}
          onChange={(e) => updateFrom(e.target.value)}
          style={dateInput}
        />
        <span style={{ fontSize: 13, color: '#9ca3af' }}>~</span>
        <input
          type="date"
          value={toVal}
          onChange={(e) => updateTo(e.target.value)}
          style={dateInput}
        />

        {/* 프리셋: 이번 달 포함 최근 N개월 */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {PRESETS.map((p) => (
            <button
              key={p.months}
              onClick={() => applyPreset(p.months)}
              style={activePreset === p.months ? presetBtnActive : presetBtn}
              title={`이번 달 포함 최근 ${p.months}개월`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {rangeLabel && (
          <span style={{
            fontSize: 12, color: '#6b7280',
            background: '#f3f4f6', padding: '3px 10px', borderRadius: 20,
            whiteSpace: 'nowrap',
          }}>
            {rangeLabel}
          </span>
        )}
        {months.length === 0 && fromVal && toVal && (
          <span style={{ fontSize: 12, color: '#dc2626' }}>시작일이 종료일보다 이후입니다</span>
        )}
      </div>

      {/* 수집 버튼 */}
      {months.length > 0 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <CollectButton bank="woori"    months={months} />
          <CollectButton bank="shinhan"  months={months} />
          <CollectButton bank="naverpay" months={months} />
        </div>
      )}

      {/* 수집 현황 점검 (월·은행별 건수, 0건=누락 의심) */}
      <CollectionCoverage months={months} />

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

const dateInput: React.CSSProperties = {
  padding: '6px 10px',
  border: '1px solid #d1d5db',
  borderRadius: 8,
  fontSize: 13,
  background: '#f9fafb',
  color: '#111827',
  cursor: 'pointer',
};

const presetBtn: React.CSSProperties = {
  padding: '5px 12px',
  border: '1px solid #d1d5db',
  borderRadius: 999,
  fontSize: 12.5,
  background: '#f9fafb',
  color: '#374151',
  cursor: 'pointer',
  lineHeight: 1.4,
  fontWeight: 600,
  whiteSpace: 'nowrap',
};
const presetBtnActive: React.CSSProperties = {
  ...presetBtn,
  background: '#0a7d3c',
  border: '1px solid #0a7d3c', // 축약형/개별 혼용 방지 (border 만 사용)
  color: '#fff',
};
