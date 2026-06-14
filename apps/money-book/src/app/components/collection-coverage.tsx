'use client';

import { useEffect, useMemo, useState } from 'react';
import { createSupabaseBrowser } from '@/lib/supabase/client';

type MonthItem = { year: number; month: number };

const BANKS: { key: string; label: string }[] = [
  { key: 'woori', label: '우리' },
  { key: 'shinhan', label: '신한' },
  { key: 'naverpay', label: '네이버페이' },
];

type CovRow = { occurred_at: string; accounts: { bank: string } | { bank: string }[] | null };

function bankOf(row: CovRow): string {
  const a = row.accounts;
  if (!a) return 'unknown';
  return Array.isArray(a) ? (a[0]?.bank ?? 'unknown') : a.bank;
}

/**
 * 선택한 수집 기간에 대해 월·은행별 실제 거래 건수를 보여준다.
 * 0건 칸은 "누락 의심"으로 강조해, 한 달이 통째로 빠진 경우를 즉시 알 수 있게 한다.
 * (스크래퍼가 특정 월을 건너뛰던 버그의 사후 점검용)
 */
export function CollectionCoverage({ months }: { months: MonthItem[] }) {
  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [loading, setLoading] = useState(false);

  // months 는 부모에서 useMemo 로 안정화된 배열. 범위 문자열을 키로 effect 갱신.
  const rangeKey = useMemo(
    () => months.map((m) => `${m.year}-${m.month}`).join(','),
    [months],
  );

  useEffect(() => {
    if (months.length === 0) {
      setCounts(null);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoading(true);
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        if (!cancelled) setLoading(false);
        return;
      }
      const first = months[0];
      const last = months[months.length - 1];
      const start = new Date(first.year, first.month - 1, 1).toISOString();
      const end = new Date(last.year, last.month, 1).toISOString();

      const { data } = await supabase
        .from('transactions')
        .select('occurred_at, accounts(bank)')
        .eq('user_id', user.id)
        .gte('occurred_at', start)
        .lt('occurred_at', end)
        .limit(10000);

      if (cancelled) return;

      const map: Record<string, number> = {};
      for (const row of (data ?? []) as unknown as CovRow[]) {
        const d = new Date(row.occurred_at);
        const ym = `${d.getFullYear()}-${d.getMonth() + 1}`;
        const bank = bankOf(row);
        map[`${ym}|${bank}`] = (map[`${ym}|${bank}`] ?? 0) + 1;
      }
      setCounts(map);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // rangeKey 가 바뀔 때만 재조회
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rangeKey, supabase]);

  if (months.length === 0) return null;

  const hasEmpty =
    counts != null &&
    months.some((m) =>
      BANKS.some((b) => (counts[`${m.year}-${m.month}|${b.key}`] ?? 0) === 0),
    );

  return (
    <div
      style={{
        marginTop: 4,
        border: '1px solid #e5e7eb',
        borderRadius: 10,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          background: '#f9fafb',
          borderBottom: '1px solid #e5e7eb',
        }}
      >
        <span style={{ fontSize: 12, fontWeight: 600, color: '#374151' }}>
          수집 현황 점검 (월·은행별 건수)
        </span>
        {loading ? (
          <span style={{ fontSize: 11, color: '#9ca3af' }}>확인 중…</span>
        ) : hasEmpty ? (
          <span style={{ fontSize: 11, color: '#b45309', fontWeight: 600 }}>
            ⚠️ 0건 칸은 누락 의심 — 해당 월 재수집을 권장합니다
          </span>
        ) : counts ? (
          <span style={{ fontSize: 11, color: '#059669', fontWeight: 600 }}>
            모든 월에 데이터가 있습니다
          </span>
        ) : null}
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
          <thead>
            <tr>
              <th style={thStyle}>월</th>
              {BANKS.map((b) => (
                <th key={b.key} style={thStyle}>
                  {b.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={`${m.year}-${m.month}`}>
                <td style={{ ...tdStyle, fontWeight: 600, color: '#374151' }}>
                  {m.year}.{String(m.month).padStart(2, '0')}
                </td>
                {BANKS.map((b) => {
                  const n = counts?.[`${m.year}-${m.month}|${b.key}`] ?? 0;
                  const empty = counts != null && n === 0;
                  return (
                    <td
                      key={b.key}
                      style={{
                        ...tdStyle,
                        textAlign: 'center',
                        color: empty ? '#b45309' : '#111827',
                        background: empty ? '#fffbeb' : undefined,
                        fontWeight: empty ? 700 : 400,
                      }}
                    >
                      {counts == null ? '–' : n === 0 ? '0 ⚠️' : n}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const thStyle: React.CSSProperties = {
  padding: '6px 12px',
  textAlign: 'left',
  fontSize: 11,
  fontWeight: 600,
  color: '#6b7280',
  borderBottom: '1px solid #e5e7eb',
  background: '#fcfcfd',
  whiteSpace: 'nowrap',
};

const tdStyle: React.CSSProperties = {
  padding: '6px 12px',
  borderBottom: '1px solid #f3f4f6',
  whiteSpace: 'nowrap',
};
