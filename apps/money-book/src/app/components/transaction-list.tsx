'use client';

import { useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  resolveCategory,
  findMatchedRule,
  isIncomeCategory,
  type CategoryKey,
  type UserCategoryRule,
} from '@packages/money/domain';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { kstDateInput } from '@/lib/period';
import { buildBankAutoConfig, bankAutoCategory, type BankDefaultRow, type BankToggleRow } from '@/lib/bank-auto';
import { detectInternalTransferIds } from '@/lib/internal-transfer';
import { useCategories } from './categories-context';
import { RuleDialog, type RuleDraft } from './rule-dialog';

export type TxRow = {
  id: string;
  user_id: string;
  occurred_at: string;
  applied_at: string | null;
  amount: string | number;
  direction: 'in' | 'out';
  counterparty: string | null;
  memo: string | null;
  source: string;
  category: string | null;
  user_note?: string | null;
  accounts: { bank: string } | { bank: string }[] | null;
};

export type RuleRow = {
  id: string;
  pattern: string;
  match_field: 'counterparty' | 'memo' | 'bank';
  match_type: 'exact' | 'contains';
  category_key: string | null;
  enabled: boolean;
  priority: number;
  amount_min?: number | null;
  amount_max?: number | null;
  exclude_from_total?: boolean;
};

function bankLabel(bank: string | null | undefined): string {
  if (bank === 'woori') return '우리은행';
  if (bank === 'shinhan') return '신한은행';
  if (bank === 'naverpay') return '네이버페이';
  return bank ?? '-';
}
function rowBank(t: TxRow): string | null {
  if (!t.accounts) return null;
  const a = Array.isArray(t.accounts) ? t.accounts[0] : t.accounts;
  return a?.bank ?? null;
}

function calendarMonthKey(input: string): string {
  const d = new Date(input);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
function compactOccurredAt(input: string): string {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(input));
}
function toUserRule(r: RuleRow): UserCategoryRule {
  return {
    id: r.id,
    pattern: r.pattern,
    matchField: r.match_field,
    matchType: r.match_type,
    categoryKey: (r.category_key ?? 'etc') as CategoryKey,
    enabled: r.enabled,
    priority: r.priority,
    amountMin: r.amount_min ?? null,
    amountMax: r.amount_max ?? null,
    excludeFromTotal: !!r.exclude_from_total,
  };
}

export function TransactionList({
  txs,
  rules: initialRules,
  userId,
  ledgerId,
  ownerEmails = {},
  bankDefaults = [],
  bankToggles = [],
  autoInternalTransfer = true,
}: {
  txs: TxRow[];
  rules: RuleRow[];
  userId: string;
  ledgerId: string;
  ownerEmails?: Record<string, string>; // user_id → email (공유 계정)
  bankDefaults?: BankDefaultRow[];
  bankToggles?: BankToggleRow[];
  autoInternalTransfer?: boolean;
}) {
  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const router = useRouter();
  const cats = useCategories();
  const bankAutoCfg = useMemo(() => buildBankAutoConfig(bankDefaults, bankToggles), [bankDefaults, bankToggles]);
  const internalIds = useMemo(
    () => (autoInternalTransfer ? detectInternalTransferIds(txs) : new Set<string>()),
    [txs, autoInternalTransfer],
  );
  // 수동 override 맵 (transactions.category 의 non-null 값)
  const [manual, setManual] = useState<Record<string, string | null>>(() => {
    const m: Record<string, string | null> = {};
    for (const t of txs) m[t.id] = t.category;
    return m;
  });
  const [rules, setRules] = useState<RuleRow[]>(initialRules);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryKey | ''>('');
  // 항목별 사용자 메모 (transactions.user_note)
  const [notes, setNotes] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const t of txs) m[t.id] = t.user_note ?? '';
    return m;
  });
  const [appliedDates, setAppliedDates] = useState<Record<string, string>>(() => {
    const dates: Record<string, string> = {};
    for (const t of txs) dates[t.id] = t.applied_at ?? kstDateInput(t.occurred_at);
    return dates;
  });
  // 메모 편집 중인 행 id (null이면 모두 보기 모드)
  const [editingNote, setEditingNote] = useState<string | null>(null);

  // 드래그 → 룰 만들기 팝업 상태
  const [dragSel, setDragSel] = useState<{
    text: string; amount: number; x: number; y: number;
  } | null>(null);
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false);
  const [ruleDialogInit, setRuleDialogInit] = useState({ pattern: '', amount: 0 });

  const userRules = useMemo(() => rules.map(toUserRule), [rules]);

  // 매칭된 룰 캐시 (UI 표시용)
  const matchedRules = useMemo(() => {
    const m: Record<string, UserCategoryRule | null> = {};
    for (const t of txs) {
      m[t.id] = findMatchedRule(
        {
          counterparty: t.counterparty,
          memo: t.memo,
          direction: t.direction,
          bank: rowBank(t),
          amount: Number(t.amount),
        },
        userRules,
      );
    }
    return m;
  }, [txs, userRules]);

  // 상대처 셀에서 마우스업 → 선택된 텍스트 감지
  function handleCounterpartyMouseUp(t: TxRow, e: React.MouseEvent) {
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? '';
    if (!text) { setDragSel(null); return; }
    setDragSel({ text, amount: Number(t.amount), x: e.clientX, y: e.clientY });
  }

  async function saveRule(draft: RuleDraft) {
    setBusy(true);
    const { data, error } = await supabase
      .from('category_rules')
      .insert({
        user_id: userId,
        ledger_id: ledgerId,
        pattern: draft.pattern,
        match_field: 'counterparty',
        match_type: draft.matchType,
        category_key: draft.categoryKey,
        enabled: true,
        priority: 0,
        exclude_from_total: draft.excludeFromTotal,
        amount_min: draft.amountMin,
        amount_max: draft.amountMax,
      })
      .select('id, pattern, match_field, match_type, category_key, enabled, priority, amount_min, amount_max, exclude_from_total')
      .single();
    setBusy(false);
    if (error || !data) { alert(`규칙 저장 실패: ${error?.message}`); return; }
    setRules((rs) => [data as RuleRow, ...rs]);
    setRuleDialogOpen(false);
    setDragSel(null);
    router.refresh();
  }

  // 월 필터 등 같은 라우트 내 네비게이션은 TransactionList를 remount하지 않고
  // 새 txs props만 전달한다. 그런데 manual state는 첫 마운트 때만 시드되므로
  // 새로 들어온 행 id는 manual에 없다(undefined) → 서버 prop(t.category)으로 폴백해야
  // stale 분류(기타) 표시를 막는다. (대시보드 dashboard-client와 동일한 폴백)
  const effManual = useMemo(() => {
    const m: Record<string, string | null> = {};
    for (const t of txs) m[t.id] = manual[t.id] !== undefined ? manual[t.id] : t.category;
    return m;
  }, [txs, manual]);

  // 메모도 동일: 네비게이션으로 새로 들어온 행은 notes state에 없으므로
  // 서버 prop(t.user_note)으로 폴백한다.
  const effNotes = useMemo(() => {
    const m: Record<string, string> = {};
    for (const t of txs) m[t.id] = notes[t.id] !== undefined ? notes[t.id] : (t.user_note ?? '');
    return m;
  }, [txs, notes]);

  // 수동 override가 걸린 거래는 규칙을 무시한다 (배지·취소선·합산제외 모두).
  // → 개별 변경이 규칙을 이기는 동작과 화면 표시를 일치시킨다.
  const displayRule = useMemo(() => {
    const m: Record<string, UserCategoryRule | null> = {};
    for (const t of txs) m[t.id] = effManual[t.id] != null ? null : matchedRules[t.id];
    return m;
  }, [txs, effManual, matchedRules]);

  // 각 거래의 최종 카테고리 (수동 > 규칙 > 은행 월별 자동 > 미분류)
  const effective = useMemo(() => {
    const m: Record<string, CategoryKey> = {};
    for (const t of txs) {
      const manualVal = effManual[t.id];
      let cat = resolveCategory(
        { counterparty: t.counterparty, memo: t.memo, direction: t.direction, bank: rowBank(t), amount: Number(t.amount) },
        manualVal,
        userRules,
      );
      // 수동/규칙으로 분류 안 된 건에만 자동분류 적용 (내계좌이체 > 은행 월별)
      if (manualVal == null && !matchedRules[t.id]) {
        if (internalIds.has(t.id) && cats.map['internal']) {
          cat = 'internal' as CategoryKey;
        } else {
          const auto = bankAutoCategory(rowBank(t), calendarMonthKey(t.occurred_at), bankAutoCfg);
          if (auto && cats.map[auto]) cat = auto as CategoryKey;
        }
      }
      m[t.id] = cat;
    }
    return m;
  }, [txs, effManual, userRules, matchedRules, internalIds, bankAutoCfg, cats]);

  // 검색: 상대처 · 메모 · 카테고리 라벨 모두 매칭 (#9)
  const matchesSearch = useCallback(
    (t: TxRow) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      if ((t.counterparty ?? '').toLowerCase().includes(q)) return true;
      if ((notes[t.id] ?? t.user_note ?? '').toLowerCase().includes(q)) return true;
      const catLabel = cats.getMeta(effective[t.id]).label.toLowerCase();
      return catLabel.includes(q);
    },
    [search, notes, effective, cats],
  );

  // 날짜 범위 조회 결과는 모두 표시한다. 서버는 Supabase 1,000행 제한을 별도로 페이지네이션해 가져온다.
  const filteredTxs = useMemo(
    () => txs.filter((t) => matchesSearch(t) && (!categoryFilter || effective[t.id] === categoryFilter)),
    [txs, matchesSearch, categoryFilter, effective],
  );
  const visibleTxs = filteredTxs;

  // 요약: 제외 카테고리(내계좌이체 등)는 합산에서 뺀다
  const summary = useMemo(() => {
    const out = new Map<CategoryKey, number>();
    let inTotal = 0;
    let outTotal = 0;
    let excludedTotal = 0;
    for (const t of txs) {
      const amt = Number(t.amount);
      const cat = effective[t.id];
      const ruleExcluded = !!displayRule[t.id]?.excludeFromTotal;
      if (cats.isExcluded(cat) || ruleExcluded) {
        excludedTotal += amt;
        continue;
      }
      // 단순 합산: 입금(+) / 출금(-). 수입 카테고리는 수입에, 그 외는 지출에 누적.
      // 입금취소(출금)는 해당 카테고리 합계를 그만큼 깎는다(음수 가능).
      const signed = t.direction === 'in' ? amt : -amt;
      if (isIncomeCategory(cat)) {
        inTotal += signed;
      } else {
        outTotal += -signed; // 지출은 출금이 +, 입금(환불 등)은 -
        out.set(cat, (out.get(cat) ?? 0) + -signed);
      }
    }
    const byCat = cats.list.map((c) => ({ meta: c, total: out.get(c.key as CategoryKey) ?? 0 }))
      .filter((x) => x.total > 0)
      .sort((a, b) => b.total - a.total);
    return { byCat, inTotal, outTotal, excludedTotal };
  }, [txs, effective, cats, displayRule]);

  // ---- 수동 override ----
  const setCategory = async (id: string, next: CategoryKey) => {
    const prev = manual[id];
    setManual((m) => ({ ...m, [id]: next }));
    const { error } = await supabase
      .from('transactions')
      .update({ category: next })
      .eq('id', id);
    if (error) {
      setManual((m) => ({ ...m, [id]: prev }));
      alert(`카테고리 저장 실패: ${error.message}`);
    } else {
      // 대시보드 등 다른 페이지의 Router Cache 무효화.
      router.refresh();
    }
  };
  const clearOverride = async (id: string) => {
    const prev = manual[id];
    setManual((m) => ({ ...m, [id]: null }));
    const { error } = await supabase
      .from('transactions')
      .update({ category: null })
      .eq('id', id);
    if (error) {
      setManual((m) => ({ ...m, [id]: prev }));
      alert(`초기화 실패: ${error.message}`);
    } else {
      router.refresh();
    }
  };

  // ---- 항목별 메모 ----
  const saveNote = async (id: string) => {
    const value = (notes[id] ?? '').trim();
    setEditingNote(null);
    const { error } = await supabase
      .from('transactions')
      .update({ user_note: value || null })
      .eq('id', id);
    if (error) {
      alert(`메모 저장 실패: ${error.message}`);
    } else {
      setNotes((m) => ({ ...m, [id]: value }));
      router.refresh();
    }
  };

  const saveAppliedDate = async (id: string, nextDate: string) => {
    const previous = appliedDates[id];
    setAppliedDates((dates) => ({ ...dates, [id]: nextDate }));
    const { error } = await supabase.from('transactions').update({ applied_at: nextDate }).eq('id', id);
    if (error) {
      setAppliedDates((dates) => ({ ...dates, [id]: previous }));
      alert(`적용일 저장 실패: ${error.message}`);
    } else {
      router.refresh();
    }
  };

  // ---- 규칙 ----
  const addRuleFromRow = async (t: TxRow) => {
    const pattern = (t.counterparty ?? '').trim();
    if (!pattern) {
      alert('상대처가 비어 있어 규칙을 만들 수 없습니다.');
      return;
    }
    if (rules.some((r) => r.match_field === 'counterparty' && r.pattern === pattern)) {
      alert(`이미 "${pattern}" 규칙이 있습니다. 아래 규칙 표에서 수정하세요.`);
      return;
    }
    setBusy(true);
    const targetCategory = effective[t.id];
    const { data, error } = await supabase
      .from('category_rules')
      .insert({
        user_id: userId,
        ledger_id: ledgerId,
        pattern,
        match_field: 'counterparty',
        match_type: 'contains',
        category_key: targetCategory,
        enabled: true,
        priority: 0,
      })
      .select('id, pattern, match_field, match_type, category_key, enabled, priority')
      .single();

    if (error || !data) {
      setBusy(false);
      alert(`규칙 추가 실패: ${error?.message}`);
      return;
    }

    // 같은 패턴(contains)으로 매칭되는 행들의 수동 override → DB 정리
    const norm = pattern.toLowerCase();
    const overriddenIds = txs
      .filter((tx) =>
        effManual[tx.id] != null &&
        (tx.counterparty ?? '').toLowerCase().includes(norm),
      )
      .map((tx) => tx.id);

    if (overriddenIds.length > 0) {
      await supabase.from('transactions').update({ category: null }).in('id', overriddenIds);
      setManual((m) => {
        const next = { ...m };
        for (const id of overriddenIds) next[id] = null;
        return next;
      });
    }

    setBusy(false);
    setRules((rs) => [data as RuleRow, ...rs]);
    router.refresh();
  };

  const patchRule = async (id: string, patch: Partial<RuleRow>) => {
    const prev = rules;
    setRules((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    const { error } = await supabase.from('category_rules').update(patch).eq('id', id);
    if (error) {
      setRules(prev);
      alert(`규칙 수정 실패: ${error.message}`);
    } else {
      router.refresh();
    }
  };
  const deleteRule = async (id: string) => {
    const prev = rules;
    setRules((rs) => rs.filter((r) => r.id !== id));
    const { error } = await supabase.from('category_rules').delete().eq('id', id);
    if (error) {
      setRules(prev);
      alert(`규칙 삭제 실패: ${error.message}`);
    } else {
      router.refresh();
    }
  };

  if (!txs.length) {
    return (
      <p style={{ color: '#666' }}>
        아직 거래내역이 없습니다. 확장 프로그램에서 수집하거나 수동으로 입력해주세요.
      </p>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      {/* 임시 숨김: 수입·지출 합계 및 카테고리(분류)별 합계
      <section style={card}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12, fontSize: 14 }}>
          <span style={{ color: '#070' }}>수입 합계 +{summary.inTotal.toLocaleString('ko-KR')}원</span>
          <span style={{ color: '#c00' }}>지출 합계 -{summary.outTotal.toLocaleString('ko-KR')}원</span>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {summary.byCat.length === 0 ? (
            <span style={{ color: '#999', fontSize: 13 }}>지출 내역 없음</span>
          ) : (
            summary.byCat.map(({ meta, total }) => (
              <div key={meta.key} style={chip}>
                <Dot color={meta.color} />
                <strong>{meta.label}</strong>
                <span style={{ color: '#c00' }}>{total.toLocaleString('ko-KR')}</span>
              </div>
            ))
          )}
        </div>
        {summary.excludedTotal > 0 && (
          <p style={{ margin: '10px 0 0', fontSize: 12, color: '#999' }}>
            ※ 내계좌이체(요약 제외) {summary.excludedTotal.toLocaleString('ko-KR')}원은 합계에서 빠졌습니다.
          </p>
        )}
      </section>
      */}

      {/* 설정 팝업으로 이동: 기존 본문 규칙 관리 UI는 렌더링하지 않는다. */}
      {false && (
        <details style={card}>
        <summary style={{ cursor: 'pointer', fontSize: 14, fontWeight: 600 }}>
          분류 규칙 {rules.filter((r) => r.match_field !== 'bank').length > 0
            ? `(${rules.filter((r) => r.match_field !== 'bank').length})`
            : ''}
        </summary>

        {/* ── 카드/계좌별 기본 분류 ── */}
        <BankRuleSection
          txs={txs}
          rules={rules}
          userId={userId}
          ledgerId={ledgerId}
          supabase={supabase}
          onRulesChange={setRules}
          busy={busy}
          setBusy={setBusy}
        />

        {/* ── 개별 규칙 (counterparty / memo) ── */}
        <p style={{ fontSize: 12, color: '#888', margin: '16px 0 8px', fontWeight: 600 }}>
          개별 규칙 (상대처 / 메모 기반)
        </p>
        <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 10px' }}>
          카드 기본 분류보다 항상 우선 적용됩니다. 아래 거래 표에서 "규칙+"을 눌러 추가하세요.
        </p>
        {rules.filter((r) => r.match_field !== 'bank').length === 0 ? (
          <p style={{ fontSize: 13, color: '#999' }}>아직 개별 규칙이 없습니다.</p>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: 'left', color: '#666', borderBottom: '1px solid #eee' }}>
                <th style={td}>패턴</th>
                <th style={td}>필드</th>
                <th style={td}>방식</th>
                <th style={td}>카테고리</th>
                <th style={td}>사용</th>
                <th style={td}></th>
              </tr>
            </thead>
            <tbody>
              {rules.filter((r) => r.match_field !== 'bank').map((r) => (
                <tr key={r.id} style={{ borderBottom: '1px solid #f4f4f4' }}>
                  <td style={td}><strong>{r.pattern}</strong></td>
                  <td style={td}>
                    <select
                      value={r.match_field}
                      onChange={(e) => patchRule(r.id, { match_field: e.target.value as RuleRow['match_field'] })}
                      style={sel}
                    >
                      <option value="counterparty">상대처</option>
                      <option value="memo">메모</option>
                    </select>
                  </td>
                  <td style={td}>
                    <label style={radioLbl}>
                      <input type="radio" name={`mt-${r.id}`}
                        checked={r.match_type === 'exact'}
                        onChange={() => patchRule(r.id, { match_type: 'exact' })}
                      /> 완전
                    </label>
                    <label style={radioLbl}>
                      <input type="radio" name={`mt-${r.id}`}
                        checked={r.match_type === 'contains'}
                        onChange={() => patchRule(r.id, { match_type: 'contains' })}
                      /> 부분
                    </label>
                  </td>
                  <td style={td}>
                    <select
                      value={r.category_key ?? 'etc'}
                      onChange={(e) => patchRule(r.id, { category_key: e.target.value })}
                      style={sel}
                    >
                      {cats.list.map((c) => (
                        <option key={c.key} value={c.key}>{c.label}</option>
                      ))}
                    </select>
                  </td>
                  <td style={td}>
                    <input type="checkbox" checked={r.enabled}
                      onChange={(e) => patchRule(r.id, { enabled: e.target.checked })}
                    />
                  </td>
                  <td style={td}>
                    <button onClick={() => deleteRule(r.id)} style={linkBtn}>삭제</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        </details>
      )}

      {/* ===== 거래 테이블 ===== */}
      <div className="mb-transaction-table">
        {/* 검색 바 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
          <div style={{ position: 'relative', flex: 1, maxWidth: 280 }}>
            <span style={{
              position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)',
              fontSize: 14, color: '#9ca3af', pointerEvents: 'none',
            }}>🔍</span>
            <input
              type="text"
              placeholder="상대처·카테고리·메모 검색…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{
                width: '100%', boxSizing: 'border-box',
                padding: '7px 10px 7px 30px',
                border: '1px solid #e5e7eb', borderRadius: 8,
                fontSize: 13, background: '#fff', outline: 'none',
              }}
            />
          </div>
          <select
            aria-label="카테고리 필터"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as CategoryKey | '')}
            style={{
              padding: '7px 9px', border: '1px solid #e5e7eb', borderRadius: 8,
              fontSize: 13, color: '#374151', background: '#fff', cursor: 'pointer',
            }}
          >
            <option value="">전체 카테고리</option>
            {cats.list.map((category) => (
              <option key={category.key} value={category.key}>{category.label}</option>
            ))}
          </select>
          {(search || categoryFilter) && (
            <button
              onClick={() => { setSearch(''); setCategoryFilter(''); }}
              style={{ ...linkBtn, color: '#9ca3af', fontSize: 13 }}
            >✕ 초기화</button>
          )}
          <span style={{ fontSize: 12, color: '#9ca3af', marginLeft: 'auto' }}>
            {(search || categoryFilter)
              ? `${filteredTxs.length} / ${txs.length}건`
              : `${txs.length}건`}
          </span>
        </div>

      <table className="mb-table-card" style={{ width: '100%', borderCollapse: 'collapse' }}>
        <colgroup>
          <col style={{ width: 188 }} />
          <col style={{ width: '20%' }} />
          <col style={{ width: 112 }} />
          <col style={{ width: 150 }} />
          <col style={{ width: '24%' }} />
          <col style={{ width: 120 }} />
        </colgroup>
        <thead>
          <tr style={{ textAlign: 'left', borderBottom: '2px solid #eee' }}>
            <th style={th}>일시</th>
            <th style={th}>상대처</th>
            <th style={{ ...th, textAlign: 'right' }}>금액</th>
            <th style={th}>카테고리</th>
            <th style={th}>메모</th>
            <th style={th}>출처</th>
          </tr>
        </thead>
        <tbody>
          {visibleTxs.map((t) => {
            const cat = effective[t.id];
            const meta = cats.getMeta(cat);
            const overridden = effManual[t.id] != null;
            const activeRule = displayRule[t.id];
            const excluded = cats.isExcluded(cat) || !!activeRule?.excludeFromTotal;
            const strike: React.CSSProperties = excluded
              ? { textDecoration: 'line-through', color: '#bbb' }
              : {};
            return (
              <tr key={t.id} style={{ borderBottom: '1px solid #f2f2f2' }}>
                <td data-label="일시" style={{ ...td, ...strike, whiteSpace: 'nowrap' }}>
                  <div>{compactOccurredAt(t.occurred_at)}</div>
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 11, color: '#6b7280', textDecoration: 'none' }}>
                    적용일
                    <input
                      type="date"
                      value={appliedDates[t.id] ?? t.applied_at ?? kstDateInput(t.occurred_at)}
                      onChange={(event) => saveAppliedDate(t.id, event.target.value)}
                      style={{ padding: '2px 4px', border: '1px solid #d1d5db', borderRadius: 5, fontSize: 11, background: '#fff' }}
                    />
                  </label>
                </td>
                <td
                  data-label="상대처"
                  className="mb-counterparty-cell"
                  style={{ ...td, ...strike, cursor: 'text' }}
                  onMouseUp={(e) => handleCounterpartyMouseUp(t, e)}
                >
                  {t.counterparty ?? '-'}
                </td>
                <td
                  data-label="금액"
                  style={{
                    ...td,
                    textAlign: 'right',
                    color: excluded ? '#bbb' : t.direction === 'out' ? '#c00' : '#070',
                    textDecoration: excluded ? 'line-through' : 'none',
                  }}
                >
                  {t.direction === 'out' ? '-' : '+'}
                  {Number(t.amount).toLocaleString('ko-KR')}
                </td>
                <td data-label="카테고리" style={{ ...td, whiteSpace: 'nowrap', overflow: 'hidden' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                    <Dot color={meta.color} />
                    <select
                      value={cat}
                      onChange={(e) => setCategory(t.id, e.target.value as CategoryKey)}
                      style={{ ...sel, minWidth: 0, maxWidth: 112, overflow: 'hidden', textOverflow: 'ellipsis' }}
                    >
                      {cats.list.map((c) => (
                        <option key={c.key} value={c.key}>{c.label}</option>
                      ))}
                    </select>
                    {overridden && (
                      <button onClick={() => clearOverride(t.id)} style={linkBtn} title="수동 분류 해제">↩︎</button>
                    )}
                    {activeRule && (
                      <span
                        title={`매칭 룰: "${activeRule.pattern}"`}
                        style={{
                          fontSize: 11,
                          color: '#0e7490',
                          background: '#ecfeff',
                          padding: '1px 6px',
                          borderRadius: 10,
                          minWidth: 0,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        🔖 {activeRule.pattern}
                      </span>
                    )}
                  </div>
                </td>
                <td data-label="메모" className="mb-cell-ellipsis" style={{ ...td }}>
                  {editingNote === t.id ? (
                    <input
                      type="text"
                      autoFocus
                      value={effNotes[t.id] ?? ''}
                      onChange={(e) => setNotes((m) => ({ ...m, [t.id]: e.target.value }))}
                      onBlur={() => saveNote(t.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') saveNote(t.id);
                        else if (e.key === 'Escape') {
                          setNotes((m) => ({ ...m, [t.id]: t.user_note ?? '' }));
                          setEditingNote(null);
                        }
                      }}
                      placeholder="메모 입력…"
                      style={{
                        width: '100%', boxSizing: 'border-box',
                        padding: '4px 6px', border: '1px solid #ddd',
                        borderRadius: 6, fontSize: 13, outline: 'none',
                      }}
                    />
                  ) : (
                    <button
                      onClick={() => setEditingNote(t.id)}
                      title="메모 편집"
                      style={{
                        border: 'none', background: 'none', cursor: 'text',
                        fontSize: 13, color: effNotes[t.id] ? '#374151' : '#cbd5e1',
                        padding: '4px 2px', textAlign: 'left', width: '100%',
                        overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                      }}
                    >
                      {effNotes[t.id] ? effNotes[t.id] : '메모 +'}
                    </button>
                  )}
                </td>
                <td data-label="출처" style={{ ...td, color: '#888', whiteSpace: 'nowrap' }}>
                  {bankLabel(rowBank(t))}{t.source === 'scrape' ? ' · 자동수집' : ''}
                  {t.user_id !== userId && ownerEmails[t.user_id] && (
                    <span style={{
                      marginLeft: 6,
                      padding: '1px 6px',
                      background: '#ede9fe',
                      color: '#7c3aed',
                      borderRadius: 10,
                      fontSize: 11,
                      fontWeight: 600,
                    }}>
                      {ownerEmails[t.user_id].split('@')[0]}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>

      {/* ── 드래그 후 떠다니는 "규칙 만들기" 버튼 ── */}
      {dragSel && (
        <button
          onClick={() => {
            setRuleDialogInit({ pattern: dragSel.text, amount: dragSel.amount });
            setRuleDialogOpen(true);
          }}
          style={{
            position: 'fixed',
            left: Math.min(dragSel.x, window.innerWidth - 160),
            top: dragSel.y + 8,
            zIndex: 999,
            padding: '6px 12px',
            background: '#0f172a',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            fontSize: 12,
            fontWeight: 600,
            cursor: 'pointer',
            boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
          }}
        >
          📌 "{dragSel.text}" 규칙 만들기
        </button>
      )}

      {/* ── 룰 만들기 다이얼로그 (조건부 마운트로 state 항상 fresh) ── */}
      {ruleDialogOpen && (
        <RuleDialog
          open
          initialPattern={ruleDialogInit.pattern}
          initialAmount={ruleDialogInit.amount}
          allTxs={txs}
          onCancel={() => { setRuleDialogOpen(false); setDragSel(null); }}
          onSave={saveRule}
          busy={busy}
        />
      )}
    </div>
  );
}

function Dot({ color }: { color: string }) {
  return <span style={{ width: 14, height: 14, borderRadius: 999, background: color, display: 'inline-block', flexShrink: 0, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)' }} />;
}

// ── 카드/계좌별 기본 분류 섹션 ─────────────────────────────────

const KNOWN_BANKS: { value: string; label: string }[] = [
  { value: 'woori',    label: '우리은행' },
  { value: 'shinhan',  label: '신한은행' },
  { value: 'naverpay', label: '네이버페이' },
];

function BankRuleSection({
  txs, rules, userId, ledgerId, supabase, onRulesChange, busy, setBusy,
}: {
  txs: TxRow[];
  rules: RuleRow[];
  userId: string;
  ledgerId: string;
  supabase: ReturnType<typeof import('@/lib/supabase/client').createSupabaseBrowser>;
  onRulesChange: React.Dispatch<React.SetStateAction<RuleRow[]>>;
  busy: boolean;
  setBusy: (v: boolean) => void;
}) {
  const cats = useCategories();
  const router = useRouter();
  // 실제 거래에서 사용된 은행 목록 (알려진 은행 + 미등록 은행 포함)
  const usedBanks = useMemo(() => {
    const seen = new Set<string>();
    for (const t of txs) {
      const b = rowBank(t);
      if (b) seen.add(b);
    }
    const known = KNOWN_BANKS.filter((b) => seen.has(b.value));
    const unknown = [...seen]
      .filter((b) => !KNOWN_BANKS.some((k) => k.value === b))
      .map((b) => ({ value: b, label: b }));
    return [...known, ...unknown];
  }, [txs]);

  // 은행별 현재 규칙 (match_field === 'bank')
  const bankRules = rules.filter((r) => r.match_field === 'bank');

  // 임시 선택 상태 (bank → categoryKey)
  const [draft, setDraft] = useState<Record<string, string>>(() => {
    const m: Record<string, string> = {};
    for (const r of bankRules) m[r.pattern] = r.category_key ?? 'etc';
    return m;
  });

  // rules 변경 시 draft 동기화
  useMemo(() => {
    const m: Record<string, string> = {};
    for (const r of rules.filter((r) => r.match_field === 'bank')) {
      m[r.pattern] = r.category_key ?? 'etc';
    }
    setDraft((prev) => ({ ...prev, ...m }));
  }, [rules]);

  const saveBankRule = async (bank: string, categoryKey: string) => {
    setBusy(true);
    const existing = bankRules.find((r) => r.pattern === bank);
    if (existing) {
      // 업데이트
      const { error } = await supabase
        .from('category_rules')
        .update({ category_key: categoryKey })
        .eq('id', existing.id);
      if (error) { alert(`저장 실패: ${error.message}`); setBusy(false); return; }
      onRulesChange((rs) =>
        rs.map((r) => (r.id === existing.id ? { ...r, category_key: categoryKey } : r)),
      );
    } else {
      // 신규 등록
      const { data, error } = await supabase
        .from('category_rules')
        .insert({
          user_id: userId,
          ledger_id: ledgerId,
          pattern: bank,
          match_field: 'bank',
          match_type: 'exact',
          category_key: categoryKey,
          enabled: true,
          priority: 0,
        })
        .select('id, pattern, match_field, match_type, category_key, enabled, priority')
        .single();
      if (error || !data) { alert(`저장 실패: ${error?.message}`); setBusy(false); return; }
      onRulesChange((rs) => [data as RuleRow, ...rs]);
    }
    setBusy(false);
    router.refresh();
  };

  const deleteBankRule = async (bank: string) => {
    const existing = bankRules.find((r) => r.pattern === bank);
    if (!existing) return;
    setBusy(true);
    const { error } = await supabase.from('category_rules').delete().eq('id', existing.id);
    if (error) { alert(`삭제 실패: ${error.message}`); setBusy(false); return; }
    onRulesChange((rs) => rs.filter((r) => r.id !== existing.id));
    setDraft((d) => { const n = { ...d }; delete n[bank]; return n; });
    setBusy(false);
    router.refresh();
  };

  if (usedBanks.length === 0) return null;

  return (
    <div style={{ marginTop: 12 }}>
      <p style={{ fontSize: 12, color: '#888', margin: '0 0 8px', fontWeight: 600 }}>
        카드/계좌별 기본 분류
      </p>
      <p style={{ fontSize: 12, color: '#aaa', margin: '0 0 10px' }}>
        개별 규칙이 없는 거래에 적용되는 기본값입니다.
        개별 규칙 {'>'} 수동 변경 {'>'} <strong>카드별 기본</strong> {'>'} 자동분류 순으로 우선됩니다.
      </p>
      <div style={{ display: 'grid', gap: 8 }}>
        {usedBanks.map(({ value: bank, label }) => {
          const existing = bankRules.find((r) => r.pattern === bank);
          const currentCat = draft[bank] ?? '';
          const bankLabel2 = KNOWN_BANKS.find((b) => b.value === bank)?.label ?? bank;
          return (
            <div
              key={bank}
              style={{
                display: 'flex', alignItems: 'center', gap: 10,
                padding: '8px 12px', borderRadius: 8,
                background: existing ? '#f0f9ff' : '#f9fafb',
                border: `1px solid ${existing ? '#bae6fd' : '#e5e7eb'}`,
                flexWrap: 'wrap',
              }}
            >
              <span style={{
                fontSize: 13, fontWeight: 600, color: '#374151',
                minWidth: 80, whiteSpace: 'nowrap',
              }}>
                {bankLabel2}
              </span>
              <span style={{ color: '#9ca3af', fontSize: 13 }}>→</span>
              <select
                value={currentCat}
                onChange={(e) => setDraft((d) => ({ ...d, [bank]: e.target.value }))}
                style={{ ...sel, minWidth: 120 }}
              >
                <option value="">기본 분류 없음</option>
                {cats.list.map((c) => (
                  <option key={c.key} value={c.key}>{c.label}</option>
                ))}
              </select>
              <button
                onClick={() => currentCat && saveBankRule(bank, currentCat)}
                disabled={busy || !currentCat}
                style={{
                  padding: '4px 12px', borderRadius: 6, border: 'none',
                  background: '#0f172a', color: '#fff',
                  fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  opacity: busy || !currentCat ? 0.5 : 1,
                }}
              >
                저장
              </button>
              {existing && (
                <button
                  onClick={() => deleteBankRule(bank)}
                  disabled={busy}
                  style={{ ...linkBtn, color: '#dc2626' }}
                >
                  삭제
                </button>
              )}
              {existing && (
                <span style={{
                  fontSize: 11, color: '#0369a1',
                  background: '#e0f2fe', padding: '2px 7px', borderRadius: 10,
                }}>
                  ✓ 설정됨
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const card: React.CSSProperties = { border: '1px solid #eee', borderRadius: 12, padding: 16, background: '#fafafa' };
const chip: React.CSSProperties = {
  display: 'flex', alignItems: 'center', gap: 6, padding: '6px 10px',
  border: '1px solid #e5e5e5', borderRadius: 999, background: '#fff', fontSize: 13,
};
const th: React.CSSProperties = { padding: '8px 10px', fontSize: 13, color: '#555' };
const td: React.CSSProperties = { padding: '8px 10px', fontSize: 14 };
const sel: React.CSSProperties = {
  padding: '4px 6px', border: '1px solid #ddd', borderRadius: 6, fontSize: 13, background: '#fff', cursor: 'pointer',
};
const radioLbl: React.CSSProperties = { fontSize: 12, marginRight: 8, cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: 3 };
const linkBtn: React.CSSProperties = {
  border: 'none', background: 'none', color: '#2563eb', fontSize: 12, cursor: 'pointer', padding: '2px 4px',
};
