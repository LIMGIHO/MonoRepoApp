'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { useCategories } from './categories-context';

const BANKS: { value: string; label: string }[] = [
  { value: 'woori', label: '우리은행' },
  { value: 'shinhan', label: '신한은행' },
  { value: 'naverpay', label: '네이버페이' },
];

// 은행별 기본 카테고리 지정. 실제 "어느 달부터 적용"은 대시보드의 월별 체크박스로 제어.
export function BankCategorySettings({
  ledgerId,
  defaults,
}: {
  ledgerId: string;
  defaults: { bank: string; category_key: string }[];
}) {
  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const router = useRouter();
  const cats = useCategories();
  const [map, setMap] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const d of defaults) m[d.bank] = d.category_key;
    return m;
  });
  const [busy, setBusy] = useState<string | null>(null);

  const save = async (bank: string, catKey: string) => {
    const prev = map[bank] ?? '';
    setMap((m) => ({ ...m, [bank]: catKey }));
    setBusy(bank);
    const { error } = catKey
      ? await supabase.from('bank_category_default').upsert(
          { ledger_id: ledgerId, bank, category_key: catKey, updated_at: new Date().toISOString() },
          { onConflict: 'ledger_id,bank' },
        )
      : await supabase.from('bank_category_default').delete().eq('ledger_id', ledgerId).eq('bank', bank);
    setBusy(null);
    if (error) {
      setMap((m) => ({ ...m, [bank]: prev }));
      alert(`은행 카테고리 저장 실패: ${error.message}`);
      return;
    }
    router.refresh();
  };

  return (
    <div
      style={{
        display: 'grid',
        gap: 8,
        padding: '12px 14px',
        background: '#f9fafb',
        border: '1px solid #e5e7eb',
        borderRadius: 10,
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>
        은행별 기본 카테고리를 정하면, 대시보드 "은행 월별 자동분류"에서 체크한 달부터 적용됩니다.
        (개별 수동분류·규칙이 우선)
      </p>
      {BANKS.map((b) => (
        <div key={b.value} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: 13, fontWeight: 600, color: '#374151', minWidth: 80 }}>{b.label}</span>
          <span style={{ color: '#9ca3af', fontSize: 13 }}>→</span>
          <select
            value={map[b.value] ?? ''}
            disabled={busy === b.value}
            onChange={(e) => save(b.value, e.target.value)}
            style={{
              padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 8,
              fontSize: 13, background: '#fff', cursor: 'pointer', minWidth: 140,
            }}
          >
            <option value="">설정 안 함</option>
            {cats.list.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
        </div>
      ))}
    </div>
  );
}
