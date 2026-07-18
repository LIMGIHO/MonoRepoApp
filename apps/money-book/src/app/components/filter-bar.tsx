'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

export function FilterBar({
  from,
  to,
  currentBank,
  txCount,
}: {
  from: string;
  to: string;
  currentBank: string;
  txCount: number;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();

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

  return (
    <div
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
        <input name="from" type="date" defaultValue={from} aria-label="시작일" style={dateInput} />
        <span style={{ color: '#9ca3af', fontSize: 13 }}>~</span>
        <input name="to" type="date" defaultValue={to} aria-label="종료일" style={dateInput} />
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
