'use client';

import { useState } from 'react';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { useCategories, type UserCategory } from './categories-context';

/**
 * 카테고리 관리 섹션
 * - 추가/수정/삭제
 * - 삭제 시 사용중인 거래가 있으면 다른 카테고리로 일괄 이동 다이얼로그
 */
export function CategoriesManager({ userId, ledgerId }: { userId: string; ledgerId: string }) {
  const cats = useCategories();
  const supabase = useState(() => createSupabaseBrowser())[0];

  const [editing, setEditing] = useState<UserCategory | null>(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);

  // 삭제 다이얼로그 상태
  const [deleteTarget, setDeleteTarget] = useState<{
    cat: UserCategory;
    usedCount: number;
  } | null>(null);
  const [moveTo, setMoveTo] = useState<string>('');

  async function addCategory(form: FormState) {
    setBusy(true);
    const key = crypto.randomUUID();
    const sort_order = Math.max(0, ...cats.list.map((c) => c.sort_order)) + 1;
    const { error } = await supabase.from('user_categories').insert({
      user_id: userId,
      ledger_id: ledgerId,
      key,
      label: form.label,
      color: form.color,
      excluded: form.excluded,
      sort_order,
    });
    setBusy(false);
    if (error) { alert(`추가 실패: ${error.message}`); return; }
    setAdding(false);
    location.reload(); // 간단하게 새로고침 (Context는 서버에서 받음)
  }

  async function updateCategory(key: string, form: FormState) {
    setBusy(true);
    const { error } = await supabase
      .from('user_categories')
      .update({ label: form.label, color: form.color, excluded: form.excluded })
      .eq('ledger_id', ledgerId)
      .eq('key', key);
    setBusy(false);
    if (error) { alert(`수정 실패: ${error.message}`); return; }
    setEditing(null);
    location.reload();
  }

  async function startDelete(cat: UserCategory) {
    // 사용중인 거래 수 조회
    const { count } = await supabase
      .from('transactions')
      .select('id', { count: 'exact', head: true })
      .eq('ledger_id', ledgerId)
      .eq('category', cat.key);
    setDeleteTarget({ cat, usedCount: count ?? 0 });
    setMoveTo('');
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const { cat, usedCount } = deleteTarget;
    setBusy(true);
    try {
      // 1) 사용중이면 다른 카테고리로 이동 (선택 안 했으면 NULL로)
      if (usedCount > 0) {
        const newCat = moveTo || null;
        const { error: moveErr } = await supabase
          .from('transactions')
          .update({ category: newCat })
          .eq('ledger_id', ledgerId)
          .eq('category', cat.key);
        if (moveErr) throw moveErr;
      }
      // 2) 카테고리 삭제
      const { error: delErr } = await supabase
        .from('user_categories')
        .delete()
        .eq('ledger_id', ledgerId)
        .eq('key', cat.key);
      if (delErr) throw delErr;
      setDeleteTarget(null);
      location.reload();
    } catch (e: unknown) {
      alert(`삭제 실패: ${(e as { message?: string })?.message ?? e}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={card}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <h3 style={{ margin: 0, fontSize: 14, fontWeight: 700, color: '#111827' }}>
          카테고리 관리 ({cats.list.length}개)
        </h3>
        <button onClick={() => setAdding(true)} style={addBtn}>+ 추가</button>
      </div>

      {/* 목록 */}
      <div style={{ display: 'grid', gap: 6 }}>
        {cats.list.map((c) => (
          <div key={c.key} style={row}>
            <span style={{
              width: 14, height: 14, borderRadius: '50%',
              background: c.color, flexShrink: 0,
            }} />
            <span style={{ fontSize: 13, color: '#111827', minWidth: 140 }}>{c.label}</span>
            {c.excluded && (
              <span style={excludedBadge}>합계 제외</span>
            )}
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button onClick={() => setEditing(c)} style={iconBtn}>수정</button>
              <button
                onClick={() => startDelete(c)}
                style={{ ...iconBtn, color: '#dc2626' }}
                disabled={cats.list.length <= 1}
                title={cats.list.length <= 1 ? '마지막 카테고리는 삭제 불가' : ''}
              >
                삭제
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* 추가/수정 폼 */}
      {(adding || editing) && (
        <CategoryForm
          initial={editing}
          busy={busy}
          onCancel={() => { setAdding(false); setEditing(null); }}
          onSave={(form) => editing ? updateCategory(editing.key, form) : addCategory(form)}
        />
      )}

      {/* 삭제 다이얼로그 */}
      {deleteTarget && (
        <DeleteDialog
          target={deleteTarget}
          allCats={cats.list.filter((c) => c.key !== deleteTarget.cat.key)}
          moveTo={moveTo}
          onMoveToChange={setMoveTo}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
          busy={busy}
        />
      )}
    </div>
  );
}

// ── 추가/수정 폼 ────────────────────────────────────────────

interface FormState {
  label: string;
  color: string;
  excluded: boolean;
}

function CategoryForm({
  initial, busy, onCancel, onSave,
}: {
  initial: UserCategory | null;
  busy: boolean;
  onCancel: () => void;
  onSave: (f: FormState) => void;
}) {
  const [label, setLabel] = useState(initial?.label ?? '');
  const [color, setColor] = useState(initial?.color ?? '#94a3b8');
  const [excluded, setExcluded] = useState(initial?.excluded ?? false);

  return (
    <div style={dialogOverlay}>
      <div style={dialogPanel}>
        <h4 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700 }}>
          {initial ? '카테고리 수정' : '카테고리 추가'}
        </h4>
        <div style={{ display: 'grid', gap: 12 }}>
          <label style={fieldLabel}>
            이름
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="예: 헬스장"
              style={input}
              autoFocus
            />
          </label>
          <label style={fieldLabel}>
            색상
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                style={{ width: 40, height: 32, border: '1px solid #d1d5db', borderRadius: 6, cursor: 'pointer' }}
              />
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                style={{ ...input, flex: 1 }}
              />
            </div>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#374151', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={excluded}
              onChange={(e) => setExcluded(e.target.checked)}
            />
            <span>합계에서 제외 (내계좌이체 같은 카테고리)</span>
          </label>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={btnSecondary}>취소</button>
          <button
            onClick={() => onSave({ label: label.trim(), color, excluded })}
            disabled={busy || !label.trim()}
            style={btnPrimary}
          >
            {busy ? '저장중...' : '저장'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 삭제 다이얼로그 ─────────────────────────────────────────

function DeleteDialog({
  target, allCats, moveTo, onMoveToChange, onCancel, onConfirm, busy,
}: {
  target: { cat: UserCategory; usedCount: number };
  allCats: UserCategory[];
  moveTo: string;
  onMoveToChange: (v: string) => void;
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  return (
    <div style={dialogOverlay}>
      <div style={dialogPanel}>
        <h4 style={{ margin: '0 0 14px', fontSize: 15, fontWeight: 700 }}>
          "{target.cat.label}" 삭제
        </h4>
        {target.usedCount > 0 ? (
          <>
            <p style={{ margin: '0 0 12px', fontSize: 13, color: '#374151' }}>
              이 카테고리로 분류된 거래가 <strong>{target.usedCount}건</strong> 있습니다.
              어디로 옮길까요?
            </p>
            <select
              value={moveTo}
              onChange={(e) => onMoveToChange(e.target.value)}
              style={{ ...input, width: '100%' }}
            >
              <option value="">자동분류(미분류)로 되돌리기</option>
              {allCats.map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </>
        ) : (
          <p style={{ margin: 0, fontSize: 13, color: '#374151' }}>
            사용중인 거래가 없습니다. 바로 삭제됩니다.
          </p>
        )}
        <div style={{ display: 'flex', gap: 8, marginTop: 18, justifyContent: 'flex-end' }}>
          <button onClick={onCancel} style={btnSecondary}>취소</button>
          <button onClick={onConfirm} disabled={busy} style={{ ...btnPrimary, background: '#dc2626' }}>
            {busy ? '처리중...' : '삭제'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── 스타일 ──────────────────────────────────────────────────

const card: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e5e7eb',
  borderRadius: 12,
  padding: '14px 18px',
};
const row: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  padding: '6px 8px',
  borderRadius: 6,
};
const addBtn: React.CSSProperties = {
  padding: '4px 10px',
  fontSize: 12,
  fontWeight: 600,
  border: '1px solid #0f172a',
  background: '#0f172a',
  color: '#fff',
  borderRadius: 6,
  cursor: 'pointer',
};
const iconBtn: React.CSSProperties = {
  padding: '3px 8px',
  fontSize: 11,
  border: '1px solid #e5e7eb',
  background: '#fff',
  color: '#374151',
  borderRadius: 5,
  cursor: 'pointer',
};
const excludedBadge: React.CSSProperties = {
  fontSize: 10,
  padding: '1px 6px',
  borderRadius: 10,
  background: '#f1f5f9',
  color: '#475569',
};
const dialogOverlay: React.CSSProperties = {
  position: 'fixed',
  inset: 0,
  background: 'rgba(0,0,0,0.4)',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  zIndex: 1000,
};
const dialogPanel: React.CSSProperties = {
  background: '#fff',
  borderRadius: 12,
  padding: 24,
  width: 'min(90vw, 420px)',
  boxShadow: '0 10px 40px rgba(0,0,0,0.2)',
};
const fieldLabel: React.CSSProperties = {
  display: 'grid',
  gap: 4,
  fontSize: 12,
  fontWeight: 600,
  color: '#374151',
};
const input: React.CSSProperties = {
  padding: '7px 10px',
  border: '1px solid #d1d5db',
  borderRadius: 6,
  fontSize: 13,
  background: '#fff',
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
