'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

function recentMonths(): { value: string; label: string }[] {
  const result = [{ value: '', label: '전체 기간' }];
  const now = new Date();
  for (let i = 0; i < 13; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    result.push({
      value: `${y}-${m}`,
      label: i === 0
        ? `이번 달 (${y}년 ${d.getMonth() + 1}월)`
        : `${y}년 ${d.getMonth() + 1}월`,
    });
  }
  return result;
}

export function FilterBar({
  currentMonth,
  currentBank,
  txCount,
}: {
  currentMonth: string;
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

  const months = recentMonths();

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

      {/* 월 */}
      <select
        value={currentMonth}
        onChange={(e) => update('month', e.target.value)}
        style={sel}
      >
        {months.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </select>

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
