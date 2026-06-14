'use client';

import { useState } from 'react';
import type { CategoryKey } from '@packages/money/domain';
import { useCategories } from './categories-context';

export interface ManualTxDraft {
  occurredAt: string; // datetime-local 값 (로컬 시간)
  direction: 'in' | 'out';
  amount: number;
  counterparty: string;
  category: CategoryKey;
  memo: string;
}

function nowLocalInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 수동 내역 추가 다이얼로그
 *
 * 대시보드 "카테고리 세부 거래" 섹션의 "+ 내역 추가" 버튼에서 열림.
 * 자동수집되지 않은 현금 지출 등을 직접 입력한다 (source='manual').
 */
export function AddTxDialog({
  open,
  initialCategory,
  onCancel,
  onSave,
  busy,
}: {
  open: boolean;
  initialCategory: CategoryKey;
  onCancel: () => void;
  onSave: (draft: ManualTxDraft) => void;
  busy: boolean;
}) {
  const cats = useCategories();

  const [occurredAt, setOccurredAt] = useState(nowLocalInput);
  const [direction, setDirection] = useState<'in' | 'out'>('out');
  const [amount, setAmount] = useState<number>(0);
  const [counterparty, setCounterparty] = useState('');
  const [category, setCategory] = useState<CategoryKey>(initialCategory);
  const [memo, setMemo] = useState('');

  if (!open) return null;

  const handleSave = () => {
    onSave({
      occurredAt,
      direction,
      amount,
      counterparty: counterparty.trim(),
      category,
      memo: memo.trim(),
    });
  };

  return (
    <div style={overlay} onClick={onCancel}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <h4 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>➕ 내역 직접 추가</h4>

        {/* 일시 */}
        <div style={field}>
          <label style={fieldLabel}>일시</label>
          <input
            type="datetime-local"
            value={occurredAt}
            onChange={(e) => setOccurredAt(e.target.value)}
            style={input}
          />
        </div>

        {/* 입출구분 */}
        <div style={field}>
          <label style={fieldLabel}>구분</label>
          <div style={{ display: 'flex', gap: 14, fontSize: 13 }}>
            <label style={radio}>
              <input type="radio" checked={direction === 'out'} onChange={() => setDirection('out')} />
              지출(출금)
            </label>
            <label style={radio}>
              <input type="radio" checked={direction === 'in'} onChange={() => setDirection('in')} />
              수입(입금)
            </label>
          </div>
        </div>

        {/* 금액 */}
        <div style={field}>
          <label style={fieldLabel}>금액 (원)</label>
          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(Number(e.target.value))}
            style={input}
            placeholder="0"
            autoFocus
          />
        </div>

        {/* 상대처 */}
        <div style={field}>
          <label style={fieldLabel}>상대처 / 내용</label>
          <input
            type="text"
            value={counterparty}
            onChange={(e) => setCounterparty(e.target.value)}
            style={input}
            placeholder="예: 편의점, 점심"
          />
        </div>

        {/* 카테고리 */}
        <div style={field}>
          <label style={fieldLabel}>카테고리</label>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as CategoryKey)}
            style={input}
          >
            {cats.list.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
        </div>

        {/* 메모 */}
        <div style={field}>
          <label style={fieldLabel}>메모 (선택)</label>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            style={input}
            placeholder="자유 메모"
          />
        </div>

        {/* 버튼 */}
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={btnSecondary}>취소</button>
          <button
            onClick={handleSave}
            disabled={busy || !(amount > 0)}
            style={{ ...btnPrimary, opacity: busy || !(amount > 0) ? 0.5 : 1 }}
          >
            {busy ? '추가중...' : '추가'}
          </button>
        </div>
      </div>
    </div>
  );
}

const overlay: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};
const panel: React.CSSProperties = {
  background: '#fff',
  borderRadius: 12,
  padding: 24,
  width: 'min(90vw, 420px)',
  boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
};
const field: React.CSSProperties = { marginBottom: 14 };
const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: '#374151',
  marginBottom: 4,
};
const input: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid #d1d5db',
  borderRadius: 6,
  fontSize: 13,
  background: '#fff',
  width: '100%',
  boxSizing: 'border-box',
};
const radio: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 4,
  cursor: 'pointer',
  color: '#374151',
};
const btnPrimary: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  fontWeight: 600,
  border: 'none',
  background: '#0f172a',
  color: '#fff',
  borderRadius: 7,
  cursor: 'pointer',
};
const btnSecondary: React.CSSProperties = {
  padding: '7px 16px',
  fontSize: 13,
  border: '1px solid #d1d5db',
  background: '#fff',
  color: '#374151',
  borderRadius: 7,
  cursor: 'pointer',
};
