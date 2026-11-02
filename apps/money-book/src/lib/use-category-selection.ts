'use client';

import { useEffect, useRef, useState } from 'react';
import type { TxRow } from '../app/components/transaction-list';
import type { createSupabaseBrowser } from './supabase/client';

/** 수동 분류를 서버와 동기화하고, 같은 거래의 저장 요청이 뒤섞이지 않게 한다. */
export function useCategorySelection(
  txs: TxRow[],
  ledgerId: string,
  supabase: ReturnType<typeof createSupabaseBrowser>,
  refresh: () => void,
) {
  const [manual, setManual] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(txs.map(t => [t.id, t.category])),
  );
  const pending = useRef(new Set<string>());
  const [savingIds, setSavingIds] = useState(new Set<string>());

  useEffect(() => {
    setManual(previous => Object.fromEntries(txs.map(t => [
      t.id, pending.current.has(t.id) ? (previous[t.id] !== undefined ? previous[t.id] : t.category) : t.category,
    ])));
  }, [txs]);

  async function setCategory(id: string, next: string | null) {
    if (pending.current.has(id)) return;
    const previous = manual[id] !== undefined ? manual[id] : (txs.find(t => t.id === id)?.category ?? null);
    pending.current.add(id);
    setSavingIds(new Set(pending.current));
    setManual(values => ({ ...values, [id]: next }));
    try {
      const { data, error } = await supabase.from('transactions')
        .update({ category: next }).eq('id', id).eq('ledger_id', ledgerId)
        .select('id, category').single();
      if (error) throw error;
      if (!data || data.id !== id || data.category !== next) {
        throw new Error('변경된 거래를 확인하지 못했습니다. 다시 시도해 주세요.');
      }
      refresh();
    } catch (error) {
      setManual(values => ({ ...values, [id]: previous }));
      alert(`카테고리 저장 실패: ${error instanceof Error ? error.message : (error as { message?: string })?.message ?? '알 수 없는 오류'}`);
    } finally {
      pending.current.delete(id);
      setSavingIds(new Set(pending.current));
    }
  }

  return { manual, setManual, savingIds, setCategory };
}
