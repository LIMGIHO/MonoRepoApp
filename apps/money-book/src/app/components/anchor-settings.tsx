'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowser } from '@/lib/supabase/client';

export function AnchorSettings({ ledgerId, anchorDay }: { ledgerId: string; anchorDay: number }) {
  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const router = useRouter();
  const [day, setDay] = useState(anchorDay);
  const [busy, setBusy] = useState(false);

  useEffect(() => { setDay(anchorDay); }, [anchorDay]);

  const save = async (nextDay: number) => {
    const previous = day;
    setDay(nextDay);
    setBusy(true);
    let { error } = await supabase.rpc('set_ledger_anchor_day', {
      target_ledger_id: ledgerId,
      new_anchor_day: nextDay,
    });
    // 마이그레이션을 아직 적용하지 않은 DB에서는 기존 소유자 권한으로도 즉시 사용할 수 있게 폴백한다.
    if (error?.message.includes('set_ledger_anchor_day')) {
      ({ error } = await supabase.from('ledgers').update({ anchor_day: nextDay }).eq('id', ledgerId));
    }
    setBusy(false);
    if (error) {
      setDay(previous);
      alert(`기준일 저장 실패: ${error.message}`);
      return;
    }
    router.refresh();
  };

  return (
    <div style={{ display: 'grid', gap: 10, padding: '12px 14px', background: '#f9fafb', border: '1px solid #e5e7eb', borderRadius: 10 }}>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#374151' }}>
        <span style={{ fontWeight: 600 }}>월 기준일</span>
        <select value={day} disabled={busy} onChange={(e) => save(Number(e.target.value))}
          style={{ padding: '6px 10px', border: '1px solid #d1d5db', borderRadius: 8, background: '#fff', fontSize: 13 }}>
          {Array.from({ length: 31 }, (_, index) => index + 1).map((value) => <option key={value} value={value}>{value}일</option>)}
        </select>
      </label>
      <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>
        {day === 1 ? '1일은 일반 달력월(1일~말일)입니다.' : `${day}일이면 “7월”은 6/${day} ~ 7/${day - 1}로 집계됩니다.`}
      </p>
    </div>
  );
}
