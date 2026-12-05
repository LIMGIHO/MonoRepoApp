'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { kstDateInput, periodLabelOf, periodRange, shiftPeriod } from '@/lib/period';

export function FilterBar({
  from,
  to,
  currentBank,
  txCount,
  anchorDay,
}: {
  from: string;
  to: string;
  currentBank: string;
  txCount: number;
  anchorDay: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [fromValue, setFromValue] = useState(from);
  const [toValue, setToValue] = useState(to);

  // 화살표 이동처럼 URL만 바뀌는 경우에도 날짜 입력칸을 현재 조회 범위로 갱신한다.
  useEffect(() => {
    setFromValue(from);
    setToValue(to);
  }, [from, to]);

  const update = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value) params.set(key, value);
      else params.delete(key);
      router.push(`/transactions?${params.toString()}`);
    },
    [router, searchParams],
  );

  const applyDates = useCallback((formData: FormData) => {
    const nextFrom = String(formData.get('from') ?? '');
    const nextTo = String(formData.get('to') ?? '');
    if (!nextFrom || !nextTo) return;
    const params = new URLSearchParams(searchParams.toString());
    params.set('from', nextFrom);
    params.set('to', nextTo);
    params.delete('month');
    router.push(`/transactions?${params.toString()}`);
  }, [router, searchParams]);

  const movePeriod = useCallback((months: number) => {
    // 종료일은 기준일 전날이므로, 이 날짜가 속한 기준일-월을 기준으로 이동한다.
    const currentLabel = periodLabelOf(new Date(`${toValue}T12:00:00+09:00`), anchorDay);
    const nextRange = periodRange(shiftPeriod(currentLabel, months), anchorDay);
    const params = new URLSearchParams(searchParams.toString());
    const nextFrom = kstDateInput(nextRange.start);
    const nextTo = kstDateInput(new Date(new Date(nextRange.end).getTime() - 1));
    setFromValue(nextFrom);
    setToValue(nextTo);
    params.set('from', nextFrom);
    params.set('to', nextTo);
    router.push(`/transactions?${params.toString()}`);
  }, [router, searchParams, toValue, anchorDay]);

  return (
    <div
      className="mb-filter-bar"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        flexWrap: 'wrap',
        padding: '10px 14px',
        background: '#f9fafb',
        borderRadius: 10,
        border: '1px solid #e5e7eb',
      }}
    >
      <span style={{ fontSize: 13, color: '#374151', fontWeight: 600 }}>조회 조건</span>

      <form action={applyDates} style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => movePeriod(-1)} style={arrowButton} aria-label="이전 기준일 월" title="이전 기준일 월">←</button>
        <input name="from" type="date" value={fromValue} onChange={(event) => setFromValue(event.target.value)} aria-label="시작일" style={dateInput} />
        <span style={{ color: '#9ca3af', fontSize: 13 }}>~</span>
        <input name="to" type="date" value={toValue} onChange={(event) => setToValue(event.target.value)} aria-label="종료일" style={dateInput} />
        <button type="button" onClick={() => movePeriod(1)} style={arrowButton} aria-label="다음 기준일 월" title="다음 기준일 월">→</button>
        <button type="submit" style={button}>조회</button>
      </form>

      {/* 출처 */}
      <select
        value={currentBank}
        onChange={(e) => update('bank', e.target.value)}
        style={sel}
      >
        <option value="">전체</option>
        <option value="woori">우리은행</option>
        <option value="shinhan">신한은행</option>
        <option value="naverpay">네이버페이</option>
      </select>

      <span style={{ fontSize: 12, color: '#999', marginLeft: 4 }}>
        {txCount.toLocaleString('ko-KR')}건
      </span>
    </div>
  );
}

const sel: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid #ddd',
  borderRadius: 8,
  fontSize: 13,
  background: '#fff',
  cursor: 'pointer',
};
const dateInput: React.CSSProperties = { ...sel, padding: '6px 8px' };
const button: React.CSSProperties = { padding: '7px 11px', border: 'none', borderRadius: 8, background: '#0f172a', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' };
const arrowButton: React.CSSProperties = { width: 30, height: 30, padding: 0, border: '1px solid #d1d5db', borderRadius: 8, background: '#fff', color: '#374151', fontSize: 16, cursor: 'pointer' };
