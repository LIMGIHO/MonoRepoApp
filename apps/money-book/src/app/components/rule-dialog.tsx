'use client';

import { useMemo, useState } from 'react';
import { matchesRule, type CategoryKey, type UserCategoryRule } from '@packages/money/domain';
import { useCategories } from './categories-context';
import type { TxRow } from './transaction-list';

export interface RuleDraft {
  pattern: string;
  matchType: 'contains' | 'exact';
  categoryKey: CategoryKey;
  excludeFromTotal: boolean;
  /** null이면 금액 무관. min==max면 정확 일치, 다르면 범위 */
  amountMin: number | null;
  amountMax: number | null;
}

/**
 * 룰 만들기 다이얼로그
 *
 * 사용 흐름:
 *   - 사용자가 거래 행에서 상대처 텍스트 드래그
 *   - "📌 규칙 만들기" 떠다니는 버튼 → 이 다이얼로그 열림
 *   - 패턴/금액 조건/카테고리 선택 → 저장
 */
export function RuleDialog({
  open,
  initialPattern,
  initialAmount = 0,
  allTxs,
  onCancel,
  onSave,
  busy,
}: {
  open: boolean;
  initialPattern: string;
  initialAmount?: number;
  allTxs: TxRow[];
  onCancel: () => void;
  onSave: (draft: RuleDraft) => void;
  busy: boolean;
}) {
  const cats = useCategories();

  const [pattern, setPattern] = useState(initialPattern);
  const [matchType, setMatchType] = useState<'contains' | 'exact'>('contains');
  const [categoryKey, setCategoryKey] = useState<CategoryKey>(
    (cats.list[0]?.key ?? 'etc') as CategoryKey,
  );
  const [excludeFromTotal, setExcludeFromTotal] = useState(false);

  // 금액 조건
  const [useAmount, setUseAmount] = useState(false);
  const [amountMode, setAmountMode] = useState<'exact' | 'range'>('exact');
  const [amountExact, setAmountExact] = useState(initialAmount);
  const [amountMin, setAmountMin] = useState(initialAmount);
  const [amountMax, setAmountMax] = useState(initialAmount);

  // 미리보기용 + 저장용 amount min/max 계산
  const amountMinSave = !useAmount ? null : amountMode === 'exact' ? amountExact : amountMin;
  const amountMaxSave = !useAmount ? null : amountMode === 'exact' ? amountExact : amountMax;

  // 미리보기: 매칭되는 기존 거래 건수
  const matchedCount = useMemo(() => {
    if (!pattern.trim()) return 0;
    const rule: Pick<UserCategoryRule, 'pattern' | 'matchField' | 'matchType' | 'amountMin' | 'amountMax'> = {
      pattern,
      matchField: 'counterparty',
      matchType,
      amountMin: amountMinSave,
      amountMax: amountMaxSave,
    };
    let n = 0;
    for (const t of allTxs) {
      if (
        matchesRule(
          {
            counterparty: t.counterparty,
            memo: t.memo,
            direction: t.direction,
            amount: Number(t.amount),
          },
          rule,
        )
      ) n++;
    }
    return n;
  }, [pattern, matchType, amountMinSave, amountMaxSave, allTxs]);

  if (!open) return null;

  const handleSave = () => {
    const draft: RuleDraft = {
      pattern: pattern.trim(),
      matchType,
      categoryKey,
      excludeFromTotal,
      amountMin: amountMinSave,
      amountMax: amountMaxSave,
    };
    onSave(draft);
  };

  return (
    <div style={overlay} onClick={onCancel}>
      <div style={panel} onClick={(e) => e.stopPropagation()}>
        <h4 style={{ margin: '0 0 16px', fontSize: 16, fontWeight: 700 }}>📌 규칙 만들기</h4>

        {/* 패턴 */}
        <div style={field}>
          <label style={fieldLabel}>패턴 (상대처에 이 문자열이…)</label>
          <input
            type="text"
            value={pattern}
            onChange={(e) => setPattern(e.target.value)}
            style={input}
            autoFocus
          />
          <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: 12 }}>
            <label style={radio}>
              <input
                type="radio"
                checked={matchType === 'contains'}
                onChange={() => setMatchType('contains')}
              />
              포함
            </label>
            <label style={radio}>
              <input
                type="radio"
                checked={matchType === 'exact'}
                onChange={() => setMatchType('exact')}
              />
              완전일치
            </label>
          </div>
        </div>

        {/* 금액 조건 */}
        <div style={field}>
          <label style={{ ...radio, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={useAmount}
              onChange={(e) => setUseAmount(e.target.checked)}
            />
            금액 조건 추가
          </label>
          {useAmount && (
            <div style={{ marginTop: 8, padding: 10, background: '#f9fafb', borderRadius: 8 }}>
              <div style={{ display: 'flex', gap: 14, marginBottom: 8, fontSize: 12 }}>
                <label style={radio}>
                  <input
                    type="radio"
                    checked={amountMode === 'exact'}
                    onChange={() => setAmountMode('exact')}
                  />
                  정확히
                </label>
                <label style={radio}>
                  <input
                    type="radio"
                    checked={amountMode === 'range'}
                    onChange={() => setAmountMode('range')}
                  />
                  범위
                </label>
              </div>
              {amountMode === 'exact' ? (
                <input
                  type="number"
                  value={amountExact}
                  onChange={(e) => setAmountExact(Number(e.target.value))}
                  style={input}
                  placeholder="원"
                />
              ) : (
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input
                    type="number"
                    value={amountMin}
                    onChange={(e) => setAmountMin(Number(e.target.value))}
                    style={{ ...input, flex: 1 }}
                    placeholder="최소"
                  />
                  <span style={{ color: '#9ca3af' }}>~</span>
                  <input
                    type="number"
                    value={amountMax}
                    onChange={(e) => setAmountMax(Number(e.target.value))}
                    style={{ ...input, flex: 1 }}
                    placeholder="최대"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* 합산 제외 옵션 */}
        <div style={field}>
          <label style={{ ...radio, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={excludeFromTotal}
              onChange={(e) => setExcludeFromTotal(e.target.checked)}
            />
            금액 합산에서 제외
          </label>
          <p style={{ margin: '4px 0 0 24px', fontSize: 11, color: '#6b7280' }}>
            체크하면 이 룰에 매칭되는 거래는 수입/지출 합계에 포함되지 않습니다 (취소선 표시).
          </p>
        </div>

        {/* 카테고리 */}
        <div style={field}>
          <label style={fieldLabel}>카테고리</label>
          <select
            value={categoryKey}
            onChange={(e) => setCategoryKey(e.target.value as CategoryKey)}
            style={input}
          >
            {cats.list.map((c) => (
              <option key={c.key} value={c.key}>{c.label}</option>
            ))}
          </select>
        </div>

        {/* 미리보기 */}
        <div style={{
          marginTop: 8,
          padding: '8px 12px',
          background: '#fef3c7',
          borderRadius: 8,
          fontSize: 12,
          color: '#92400e',
        }}>
          ⚠️ 이 룰이 기존 거래 <strong>{matchedCount}건</strong>에 적용됩니다
        </div>

        {/* 버튼 */}
        <div style={{ display: 'flex', gap: 8, marginTop: 16, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={btnSecondary}>취소</button>
          <button
            onClick={handleSave}
            disabled={busy || !pattern.trim()}
            style={btnPrimary}
          >
            {busy ? '저장중...' : '규칙 저장'}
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
  width: 'min(90vw, 460px)',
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
