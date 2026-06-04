'use client';

import { useState, useMemo, useEffect } from 'react';
import { CollectButton } from './collect-button';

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

/** from/to 날짜 문자열을 n개월 이동 */
function shiftMonth(dateStr: string, delta: number): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  d.setMonth(d.getMonth() + delta);
  return toDateInputValue(d);
}

/** 해당 월의 마지막 날 반환 */
function lastDayOfMonth(dateStr: string): string {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return toDateInputValue(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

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

  /** 범위 전체를 n개월 이동 */
  const shiftRange = (delta: number) => {
    const newFrom = shiftMonth(fromVal, delta);
    const newTo   = lastDayOfMonth(shiftMonth(toVal, delta));
    updateFrom(newFrom);
    updateTo(newTo);
  };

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
      {/* 날짜 범위 입력 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 600, color: '#374151', whiteSpace: 'nowrap' }}>
          수집 기간
        </span>

        {/* ← 이전 달 */}
        <button onClick={() => shiftRange(-1)} style={shiftBtn} title="한 달 이전">
          ←
        </button>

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

        {/* 다음 달 → */}
        <button onClick={() => shiftRange(+1)} style={shiftBtn} title="한 달 다음">
          →
        </button>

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

const shiftBtn: React.CSSProperties = {
  padding: '5px 10px',
  border: '1px solid #d1d5db',
  borderRadius: 8,
  fontSize: 14,
  background: '#f9fafb',
  color: '#374151',
  cursor: 'pointer',
  lineHeight: 1,
  fontWeight: 600,
};
