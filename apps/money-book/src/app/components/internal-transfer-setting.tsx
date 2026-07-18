'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { createSupabaseBrowser } from '@/lib/supabase/client';

// 내 계좌이체 자동 감지 토글. ledgers.auto_internal_transfer 저장. 소유자만 변경.
export function InternalTransferSetting({
  ledgerId,
  enabled,
  canEdit,
}: {
  ledgerId: string;
  enabled: boolean;
  canEdit: boolean;
}) {
  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const router = useRouter();
  const [on, setOn] = useState(enabled);
  const [busy, setBusy] = useState(false);

  const save = async (next: boolean) => {
    const prev = on;
    setOn(next);
    setBusy(true);
    const { error } = await supabase
      .from('ledgers')
      .update({ auto_internal_transfer: next })
      .eq('id', ledgerId);
    setBusy(false);
    if (error) {
      setOn(prev);
      alert(`설정 저장 실패: ${error.message}`);
      return;
    }
    router.refresh();
  };

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
        padding: '12px 14px',
        background: '#f9fafb',
        border: '1px solid #e5e7eb',
        borderRadius: 10,
      }}
    >
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#374151', cursor: canEdit ? 'pointer' : 'not-allowed' }}>
        <input
          type="checkbox"
          checked={on}
          disabled={!canEdit || busy}
          onChange={(e) => save(e.target.checked)}
        />
        같은 금액의 입금/출금이 비슷한 시각(2분 이내)에 있으면 <b>내계좌이체(제외)</b>로 자동 분류
      </label>
      <span style={{ fontSize: 12, color: '#9ca3af' }}>· 합계·카테고리 집계에서 제외됩니다 (수동분류·규칙이 우선)</span>
      {!canEdit && <span style={{ fontSize: 12, color: '#dc2626' }}>· 소유자만 변경 가능</span>}
    </div>
  );
}
