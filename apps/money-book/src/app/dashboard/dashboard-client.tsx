'use client';

import { useState, useMemo, useCallback, useEffect } from 'react';
import Link from 'next/link';
import {
  resolveCategory,
  findMatchedRule,
  isIncomeCategory,
  type CategoryKey,
  type UserCategoryRule,
} from '@packages/money/domain';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { useCategories } from '../components/categories-context';
import { RuleDialog, type RuleDraft } from '../components/rule-dialog';
import type { TxRow, RuleRow } from '../components/transaction-list';

// ── 유틸 ────────────────────────────────────────────────────

function toUserRule(r: RuleRow): UserCategoryRule {
  return {
    id: r.id,
    pattern: r.pattern,
    matchField: r.match_field,
    matchType: r.match_type,
    categoryKey: (r.category_key ?? 'etc') as CategoryKey,
    enabled: r.enabled,
    priority: r.priority,
  };
}
function rowBank(t: TxRow): string | null {
  if (!t.accounts) return null;
  const a = Array.isArray(t.accounts) ? t.accounts[0] : t.accounts;
  return a?.bank ?? null;
}
function bankLabel(b: string | null): string {
  if (b === 'woori') return '우리은행';
  if (b === 'shinhan') return '신한은행';
  if (b === 'naverpay') return '네이버페이';
  return b ?? '-';
}
function fmt(n: number): string {
  return n.toLocaleString('ko-KR');
}
function fmtShort(n: number): string {
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}억`;
  if (n >= 10_000) return `${Math.floor(n / 10_000)}만`;
  return fmt(n);
}

// ── 타입 ────────────────────────────────────────────────────

interface MonthPoint {
  key: string;     // "2026-06"
  label: string;   // "6월"
  income: number;
  expense: number;
}

interface CatPoint {
  key: CategoryKey;
  label: string;
  color: string;
  amount: number;
  count: number;
  pct: number;
  txList: TxRow[];
}

// ── 메인 컴포넌트 ───────────────────────────────────────────

export function DashboardClient({
  txs,
  rules: initialRules,
  userId,
}: {
  txs: TxRow[];
  rules: RuleRow[];
  userId: string;
}) {
  const cats = useCategories();
  const [period, setPeriod] = useState(6);
  const [selectedCat, setSelectedCat] = useState<CategoryKey | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(null);
  const [localRules, setLocalRules] = useState<RuleRow[]>(initialRules);
  const [busy, setBusy] = useState(false);
  const [pendingCat, setPendingCat] = useState<{ tx: TxRow; nextCat: CategoryKey } | null>(null);

  // 드래그 → 룰 만들기 팝업 상태
  const [dragSel, setDragSel] = useState<{ text: string; amount: number; x: number; y: number } | null>(null);
  const [ruleDialogOpen, setRuleDialogOpen] = useState(false);
  const [ruleDialogInit, setRuleDialogInit] = useState({ pattern: '', amount: 0 });
  // 카테고리 수동 override (dashboard 내에서 변경한 것 추적)
  const [manual, setManual] = useState<Record<string, string | null>>(() => {
    const m: Record<string, string | null> = {};
    for (const t of txs) m[t.id] = t.category;
    return m;
  });

  const supabase = useMemo(() => createSupabaseBrowser(), []);

  const toggleMonth = useCallback(
    (key: string) => {
      setSelectedMonth((prev) => {
        if (prev === key) {
          setSelectedCat(null);
          return null;
        }
        return key;
      });
    },
    [],
  );

  // 월 선택 시 → 해당 월의 첫 번째 항목(수입 or catData[0]) 자동 선택
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (selectedMonth === null) return;
    if (incomePoint) {
      setSelectedCat('salary');
    } else if (catData.length > 0) {
      setSelectedCat(catData[0].key);
    }
  }, [selectedMonth]);

  const userRules = useMemo(() => localRules.map(toUserRule), [localRules]);

  // 각 거래에 매칭된 룰 (excludeFromTotal 처리용)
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

  // 통합 제외 판정: 카테고리 excluded OR 매칭 룰 excludeFromTotal
  const isTxExcluded = useCallback(
    (t: TxRow, cat: CategoryKey) =>
      cats.isExcluded(cat) || !!matchedRules[t.id]?.excludeFromTotal,
    [cats, matchedRules],
  );

  // 각 거래의 최종 카테고리 (수동 override 반영)
  const effectiveCat = useMemo(() => {
    const m: Record<string, CategoryKey> = {};
    for (const t of txs) {
      m[t.id] = resolveCategory(
        { counterparty: t.counterparty, memo: t.memo, direction: t.direction, bank: rowBank(t), amount: Number(t.amount) },
        manual[t.id] !== undefined ? manual[t.id] : t.category,
        userRules,
      );
    }
    return m;
  }, [txs, manual, userRules]);

  // 카테고리 변경 (DB 저장 + 로컬 반영)
  const setCategory = useCallback(async (id: string, next: CategoryKey) => {
    const prev = manual[id];
    setManual((m) => ({ ...m, [id]: next }));
    const { error } = await supabase.from('transactions').update({ category: next }).eq('id', id);
    if (error) {
      setManual((m) => ({ ...m, [id]: prev }));
      alert(`카테고리 저장 실패: ${error.message}`);
    }
  }, [supabase, manual]);

  // 상대처 셀에서 마우스업 → 선택된 텍스트 + 거래 금액 감지
  function handleCounterpartyMouseUp(t: TxRow, e: React.MouseEvent) {
    const sel = window.getSelection();
    const text = sel?.toString().trim() ?? '';
    if (!text) { setDragSel(null); return; }
    setDragSel({ text, amount: Number(t.amount), x: e.clientX, y: e.clientY });
  }

  // 룰 저장 (드래그 → 다이얼로그 → 저장)
  async function saveRule(draft: RuleDraft) {
    setBusy(true);
    const { data, error } = await supabase
      .from('category_rules')
      .insert({
        user_id: userId,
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
    setLocalRules((rs) => [data as RuleRow, ...rs]);
    setRuleDialogOpen(false);
    setDragSel(null);
  }

  // 규칙 추가 (상대처 기준 contains 규칙)
  // overrideCat: 팝업에서 선택한 카테고리를 직접 넘길 때 사용 (effectiveCat 대신)
  const addRule = useCallback(async (t: TxRow, overrideCat?: CategoryKey) => {
    const pattern = (t.counterparty ?? '').trim();
    if (!pattern) { alert('상대처가 비어 있어 규칙을 만들 수 없습니다.'); return; }
    if (localRules.some((r) => r.match_field === 'counterparty' && r.pattern === pattern)) {
      alert(`이미 "${pattern}" 규칙이 있습니다. 거래내역 탭에서 수정하세요.`);
      return;
    }
    setBusy(true);
    const targetCategory = overrideCat ?? effectiveCat[t.id];
    const { data, error } = await supabase
      .from('category_rules')
      .insert({
        user_id: userId,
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
    // 패턴(contains)으로 매칭되는 행들의 수동 override → DB 정리
    const norm = pattern.toLowerCase();
    const overriddenIds = txs
      .filter((tx) =>
        manual[tx.id] != null &&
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
    setLocalRules((rs) => [data as RuleRow, ...rs]);
  }, [supabase, userId, localRules, effectiveCat, txs, manual]);

  // 선택 기간 필터
  const periodTxs = useMemo(() => {
    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - period);
    cutoff.setDate(1);
    cutoff.setHours(0, 0, 0, 0);
    return txs.filter((t) => new Date(t.occurred_at) >= cutoff);
  }, [txs, period]);

  // 월별 집계
  const monthlyData = useMemo((): MonthPoint[] => {
    const now = new Date();
    const map = new Map<string, MonthPoint>();
    for (let i = period - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      map.set(key, { key, label: `${d.getMonth() + 1}월`, income: 0, expense: 0 });
    }
    for (const t of periodTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat)) continue;
      const d = new Date(t.occurred_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const m = map.get(key);
      if (!m) continue;
      const amt = Number(t.amount);
      const incomeCat = isIncomeCategory(cat);
      // 수입 카테고리: in=+income, out=-income (입금 취소)
      // 지출 카테고리: out=+expense, in=-expense (환불/취소)
      if (incomeCat) {
        if (t.direction === 'in') m.income += amt;
        else m.income -= amt;
      } else {
        if (t.direction === 'out') m.expense += amt;
        else m.expense -= amt;
      }
    }
    return Array.from(map.values());
  }, [periodTxs, effectiveCat, period, isTxExcluded]);

  // 카테고리 집계 대상: 선택 월 or 전체 기간
  const catTxs = useMemo(() => {
    if (!selectedMonth) return periodTxs;
    return periodTxs.filter((t) => {
      const d = new Date(t.occurred_at);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      return key === selectedMonth;
    });
  }, [periodTxs, selectedMonth]);

  // 카테고리별 집계 (지출 카테고리만, in 거래는 차감)
  const catData = useMemo((): CatPoint[] => {
    const agg = new Map<CategoryKey, { amount: number; count: number; txs: TxRow[] }>();
    for (const t of catTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat) || isIncomeCategory(cat)) continue;
      if (!agg.has(cat)) agg.set(cat, { amount: 0, count: 0, txs: [] });
      const c = agg.get(cat)!;
      const sign = t.direction === 'out' ? 1 : -1;
      c.amount += sign * Number(t.amount);
      c.count++;
      c.txs.push(t);
    }
    const total = Array.from(agg.values()).reduce((s, c) => s + c.amount, 0);
    return cats.list.filter((c) => !c.excluded && agg.has(c.key as CategoryKey))
      .map((c) => {
        const k = c.key as CategoryKey;
        return {
          key: k,
          label: c.label,
          color: c.color,
          amount: agg.get(k)!.amount,
          count: agg.get(k)!.count,
          pct: total > 0 ? (agg.get(k)!.amount / total) * 100 : 0,
          txList: agg.get(k)!.txs.sort(
            (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime(),
          ),
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [catTxs, effectiveCat, isTxExcluded, cats]);

  // 요약 — 선택 월 있으면 해당 월만, 없으면 전체 기간
  const summary = useMemo(() => {
    let income = 0, expense = 0;
    for (const t of catTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat)) continue;
      const amt = Number(t.amount);
      if (isIncomeCategory(cat)) {
        if (t.direction === 'in') income += amt;
        else income -= amt;
      } else {
        if (t.direction === 'out') expense += amt;
        else expense -= amt;
      }
    }
    return { income, expense, net: income - expense };
  }, [catTxs, effectiveCat, isTxExcluded]);

  // 수입 집계 — 제외 카테고리(기타수입·내계좌이체)가 아닌 direction=in 거래
  // 수동 분류로 기타수입 → salary 등으로 바꾼 것도 여기 포함됨
  const incomePoint = useMemo((): CatPoint | null => {
    const txList: TxRow[] = [];
    let net = 0;
    for (const t of catTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat)) continue;
      if (!isIncomeCategory(cat)) continue;
      if (t.direction === 'in') {
        txList.push(t);
        net += Number(t.amount);
      } else if (t.direction === 'out' && cat === 'salary') {
        // 입금 취소 등 salary 마이너스
        txList.push(t);
        net -= Number(t.amount);
      }
    }
    if (txList.length === 0) return null;
    return {
      key: 'salary' as CategoryKey,
      label: '수입',
      color: '#0a7d3c',
      amount: net,
      count: txList.length,
      pct: 0,
      txList: txList.sort(
        (a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime(),
      ),
    };
  }, [catTxs, effectiveCat, isTxExcluded]);

  const toggleCat = useCallback(
    (key: CategoryKey) => setSelectedCat((prev) => (prev === key ? null : key)),
    [],
  );

  const selectedPoint =
    catData.find((c) => c.key === selectedCat) ??
    (selectedCat === 'salary' ? incomePoint : null) ??
    null;

  return (
    <div style={{ display: 'grid', gap: 20 }}>

      {/* ── 기간 탭 ── */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 13, color: '#6b7280', marginRight: 4 }}>조회 기간</span>
        {[3, 6, 12].map((m) => (
          <button
            key={m}
            onClick={() => { setPeriod(m); setSelectedCat(null); setSelectedMonth(null); }}
            style={{
              padding: '6px 14px',
              borderRadius: 20,
              border: period === m ? 'none' : '1px solid #e5e7eb',
              background: period === m ? '#0f172a' : '#fff',
              color: period === m ? '#fff' : '#374151',
              fontSize: 13,
              fontWeight: period === m ? 600 : 400,
              cursor: 'pointer',
            }}
          >
            {m}개월
          </button>
        ))}
      </div>

      {/* ── 요약 카드 ── */}
      {(() => {
        const monthLabel = selectedMonth
          ? monthlyData.find((m) => m.key === selectedMonth)?.label ?? selectedMonth
          : null;
        return (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
            <SummaryCard label="수입 합계" sub={monthLabel} value={summary.income} color="#059669" sign="+" />
            <SummaryCard label="지출 합계" sub={monthLabel} value={summary.expense} color="#dc2626" sign="-" />
            <SummaryCard
              label="순수익"
              sub={monthLabel}
              value={Math.abs(summary.net)}
              color={summary.net >= 0 ? '#2563eb' : '#9333ea'}
              sign={summary.net >= 0 ? '+' : '-'}
            />
          </div>
        );
      })()}

      {/* ── 월별 추이 ── */}
      <section style={card}>
        <h3 style={sectionTitle}>월별 수입 / 지출 추이</h3>
        <TrendChart
          data={monthlyData}
          hoveredMonth={hoveredMonth}
          selectedMonth={selectedMonth}
          onHover={setHoveredMonth}
          onSelect={toggleMonth}
        />
      </section>

      {/* ── 카테고리 분석 ── */}
      <section style={card}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16, flexWrap: 'wrap', gap: 8 }}>
          <h3 style={{ ...sectionTitle, margin: 0 }}>
            카테고리별 지출
            {selectedMonth && (
              <span style={{ fontSize: 13, fontWeight: 400, color: '#6b7280', marginLeft: 8 }}>
                ({monthlyData.find((m) => m.key === selectedMonth)?.label ?? selectedMonth})
              </span>
            )}
          </h3>
          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            <button
              onClick={() => setSelectedMonth(null)}
              style={{
                padding: '4px 11px',
                borderRadius: 14,
                border: !selectedMonth ? 'none' : '1px solid #e5e7eb',
                background: !selectedMonth ? '#0f172a' : '#f9fafb',
                color: !selectedMonth ? '#fff' : '#6b7280',
                fontSize: 12,
                fontWeight: !selectedMonth ? 600 : 400,
                cursor: 'pointer',
              }}
            >
              전체
            </button>
            {monthlyData.map((m) => (
              <button
                key={m.key}
                onClick={() => toggleMonth(m.key)}
                style={{
                  padding: '4px 11px',
                  borderRadius: 14,
                  border: selectedMonth === m.key ? 'none' : '1px solid #e5e7eb',
                  background: selectedMonth === m.key ? '#0f172a' : '#f9fafb',
                  color: selectedMonth === m.key ? '#fff' : '#6b7280',
                  fontSize: 12,
                  fontWeight: selectedMonth === m.key ? 600 : 400,
                  cursor: 'pointer',
                }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
        {catData.length === 0 ? (
          <p style={{ color: '#9ca3af', fontSize: 13 }}>지출 내역이 없습니다.</p>
        ) : (
          <div style={{ display: 'flex', gap: 32, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            {/* 도넛 차트 */}
            <DonutChart
              data={catData}
              selectedCat={selectedCat}
              onSelect={toggleCat}
            />
            {/* 카테고리 목록 */}
            <div style={{ flex: 1, minWidth: 260, display: 'grid', gap: 6 }}>
              {/* 급여/수입 행 — 도넛 차트와 별개로 맨 위에 표시 */}
              {incomePoint && (
                <div
                  onClick={() => toggleCat('salary')}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    padding: '8px 10px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    gap: 8,
                    background: selectedCat === 'salary' ? `${incomePoint.color}20` : '#f0fdf4',
                    border: selectedCat === 'salary'
                      ? `1px solid ${incomePoint.color}80`
                      : '1px solid #bbf7d0',
                    marginBottom: 2,
                  }}
                >
                  <span style={{
                    display: 'inline-block',
                    padding: '1px 6px',
                    borderRadius: 4,
                    background: '#d1fae5',
                    color: '#065f46',
                    fontSize: 10,
                    fontWeight: 700,
                    whiteSpace: 'nowrap',
                  }}>수입</span>
                  <span style={{
                    display: 'inline-block', width: 8, height: 8,
                    borderRadius: '50%', background: incomePoint.color, flexShrink: 0,
                  }} />
                  <span style={{ fontSize: 13, color: '#374151', flex: 1 }}>{incomePoint.label}</span>
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#059669', whiteSpace: 'nowrap' }}>
                    +{fmtShort(incomePoint.amount)}원
                  </span>
                  <span style={{ fontSize: 11, color: '#9ca3af', whiteSpace: 'nowrap' }}>
                    {incomePoint.count}건
                  </span>
                </div>
              )}
              {catData.map((c) => (
                <CatRow
                  key={c.key}
                  point={c}
                  selected={selectedCat === c.key}
                  onClick={() => toggleCat(c.key)}
                />
              ))}
            </div>
          </div>
        )}
      </section>

      {/* ── 카테고리 세부 거래 ── */}
      {selectedPoint && (
        <section style={{ ...card, borderTop: `3px solid ${selectedPoint.color}` }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
            <h3 style={{ ...sectionTitle, margin: 0 }}>
              <span
                style={{
                  display: 'inline-block',
                  width: 10,
                  height: 10,
                  borderRadius: '50%',
                  background: selectedPoint.color,
                  marginRight: 8,
                }}
              />
              {selectedPoint.label} 상세 ({selectedPoint.count}건 ·{' '}
              <span style={{ color: selectedPoint.key === 'salary' ? '#059669' : 'inherit' }}>
                {selectedPoint.key === 'salary' ? '+' : ''}{fmt(selectedPoint.amount)}원
              </span>)
            </h3>
            <button
              onClick={() => setSelectedCat(null)}
              style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#9ca3af' }}
            >
              ✕
            </button>
          </div>
          {/* ── 카테고리 변경 확인 패널 ── */}
          {pendingCat && (
            <div style={{
              marginBottom: 12,
              padding: '12px 16px',
              background: '#fffbeb',
              border: '1px solid #fcd34d',
              borderRadius: 10,
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}>
              <span style={{ fontSize: 13, color: '#92400e', flex: 1 }}>
                <strong>"{pendingCat.tx.counterparty}"</strong>을(를){' '}
                <strong style={{ color: cats.getMeta(pendingCat.nextCat).color }}>
                  {cats.getMeta(pendingCat.nextCat).label}
                </strong>
                (으)로 변경합니다. 규칙으로도 등록할까요?
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  onClick={async () => {
                    const { tx, nextCat } = pendingCat;
                    setPendingCat(null);
                    await setCategory(tx.id, nextCat);
                    await addRule(tx, nextCat);
                  }}
                  disabled={busy}
                  style={{
                    padding: '5px 12px', borderRadius: 7, border: 'none',
                    background: '#0f172a', color: '#fff',
                    fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  }}
                >
                  규칙으로 등록
                </button>
                <button
                  onClick={async () => {
                    const { tx, nextCat } = pendingCat;
                    setPendingCat(null);
                    await setCategory(tx.id, nextCat);
                  }}
                  disabled={busy}
                  style={{
                    padding: '5px 12px', borderRadius: 7,
                    border: '1px solid #d1d5db', background: '#fff',
                    fontSize: 12, cursor: 'pointer', color: '#374151',
                  }}
                >
                  그냥 변경
                </button>
                <button
                  onClick={() => setPendingCat(null)}
                  style={{
                    padding: '5px 10px', borderRadius: 7,
                    border: 'none', background: 'none',
                    fontSize: 13, cursor: 'pointer', color: '#9ca3af',
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
          )}

          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #f3f4f6', color: '#6b7280' }}>
                <th style={th}>일시</th>
                <th style={th}>상대처</th>
                <th style={{ ...th, textAlign: 'right' }}>금액</th>
                <th style={th}>출처</th>
                <th style={th}>카테고리</th>
                <th style={th}></th>
              </tr>
            </thead>
            <tbody>
              {selectedPoint.txList.map((t) => {
                const isPending = pendingCat?.tx.id === t.id;
                const curCat = isPending ? pendingCat!.nextCat : effectiveCat[t.id];
                const meta = cats.getMeta(curCat);
                const pattern = (t.counterparty ?? '').trim();
                const hasRule = localRules.some(
                  (r) => r.match_field === 'counterparty' && r.pattern === pattern,
                );
                return (
                  <tr
                    key={t.id}
                    style={{
                      borderBottom: '1px solid #f9fafb',
                      background: isPending ? '#fffbeb' : 'transparent',
                    }}
                  >
                    <td style={{ ...td, color: '#6b7280', whiteSpace: 'nowrap' }}>
                      {new Date(t.occurred_at).toLocaleString('ko-KR', {
                        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
                      })}
                    </td>
                    <td
                      style={{ ...td, cursor: 'text' }}
                      onMouseUp={(e) => handleCounterpartyMouseUp(t, e)}
                    >
                      {t.counterparty ?? '-'}
                    </td>
                    <td style={{
                      ...td, textAlign: 'right', fontWeight: 600,
                      color: t.direction === 'in' ? '#059669' : '#dc2626',
                    }}>
                      {t.direction === 'in' ? '+' : '-'}{fmt(Number(t.amount))}
                    </td>
                    <td style={{ ...td, color: '#9ca3af', whiteSpace: 'nowrap' }}>
                      {bankLabel(rowBank(t))}
                    </td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      <select
                        value={curCat}
                        onChange={(e) => {
                          const nextCat = e.target.value as CategoryKey;
                          if (nextCat !== effectiveCat[t.id]) {
                            setPendingCat({ tx: t, nextCat });
                          }
                        }}
                        style={{
                          padding: '3px 6px',
                          borderRadius: 6,
                          border: `1.5px solid ${meta.color}50`,
                          background: `${meta.color}12`,
                          color: meta.color,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          outline: 'none',
                        }}
                      >
                        {cats.list.filter((c) => !c.excluded).map((c) => (
                          <option key={c.key} value={c.key}>{c.label}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ ...td, whiteSpace: 'nowrap' }}>
                      {hasRule ? (
                        <span style={{ fontSize: 11, color: '#10b981', fontWeight: 600 }}>
                          ✓ 규칙
                        </span>
                      ) : (
                        <button
                          onClick={() => void addRule(t)}
                          disabled={busy || !pattern}
                          title={`"${pattern}" 상대처를 현재 카테고리 규칙으로 등록`}
                          style={{
                            border: 'none',
                            background: 'none',
                            color: busy ? '#d1d5db' : '#2563eb',
                            fontSize: 12,
                            cursor: busy || !pattern ? 'default' : 'pointer',
                            padding: '2px 4px',
                            fontWeight: 500,
                          }}
                        >
                          규칙+
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {/* ── 드래그 후 떠다니는 "규칙 만들기" 버튼 ── */}
      {dragSel && (
        <button
          onClick={() => {
            setRuleDialogInit({ pattern: dragSel.text, amount: dragSel.amount });
            setRuleDialogOpen(true);
          }}
          style={{
            position: 'fixed',
            left: Math.min(dragSel.x, window.innerWidth - 200),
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

      {/* ── 룰 만들기 다이얼로그 (조건부 마운트) ── */}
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

// ── 요약 카드 ───────────────────────────────────────────────

function SummaryCard({
  label, sub, value, color, sign,
}: { label: string; sub?: string | null; value: number; color: string; sign: string }) {
  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: 12,
        padding: '16px 20px',
      }}
    >
      <p style={{ margin: 0, fontSize: 12, color: '#9ca3af', marginBottom: 6 }}>
        {label}
        {sub && (
          <span style={{
            marginLeft: 6, fontSize: 11, fontWeight: 600,
            color: '#fff', background: '#0f172a',
            padding: '1px 6px', borderRadius: 10,
          }}>
            {sub}
          </span>
        )}
      </p>
      <p style={{ margin: 0, fontSize: 22, fontWeight: 700, color, letterSpacing: '-0.03em' }}>
        {sign}{fmtShort(value)}
        <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 2 }}>원</span>
      </p>
      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#d1d5db' }}>
        {fmt(value)}원
      </p>
    </div>
  );
}

// ── 월별 바 차트 ─────────────────────────────────────────────

function TrendChart({
  data, hoveredMonth, selectedMonth, onHover, onSelect,
}: {
  data: MonthPoint[];
  hoveredMonth: string | null;
  selectedMonth: string | null;
  onHover: (k: string | null) => void;
  onSelect: (k: string) => void;
}) {
  const maxVal = Math.max(...data.flatMap((d) => [d.income, d.expense]), 1);
  const chartH = 180;

  return (
    <div>
      {/* 범례 */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 12, fontSize: 12, color: '#6b7280', alignItems: 'center' }}>
        <span><span style={{ ...dot, background: '#34d399' }} />수입</span>
        <span><span style={{ ...dot, background: '#f87171' }} />지출</span>
        <span style={{ marginLeft: 'auto', color: '#9ca3af' }}>막대 클릭 → 해당 월 카테고리 필터</span>
      </div>

      {/* 차트 영역 */}
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: chartH + 24, overflowX: 'auto' }}>
        {data.map((d) => {
          const isHovered = hoveredMonth === d.key;
          const isSelected = selectedMonth === d.key;
          const isDimmed = selectedMonth !== null && !isSelected;
          const incH = Math.round((d.income / maxVal) * chartH);
          const expH = Math.round((d.expense / maxVal) * chartH);
          return (
            <div
              key={d.key}
              onMouseEnter={() => onHover(d.key)}
              onMouseLeave={() => onHover(null)}
              onClick={() => onSelect(d.key)}
              style={{
                flex: 1,
                minWidth: 36,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                position: 'relative',
                cursor: 'pointer',
                borderRadius: 6,
                padding: '4px 2px 0',
                background: isSelected ? 'rgba(15,23,42,0.05)' : 'transparent',
                outline: isSelected ? '2px solid #0f172a' : '2px solid transparent',
                transition: 'background 0.15s',
              }}
            >
              {/* Hover 툴팁 */}
              {isHovered && (
                <div style={{
                  position: 'absolute',
                  bottom: chartH + 28,
                  left: '50%',
                  transform: 'translateX(-50%)',
                  background: '#1e293b',
                  color: '#fff',
                  borderRadius: 8,
                  padding: '8px 12px',
                  fontSize: 12,
                  whiteSpace: 'nowrap',
                  zIndex: 10,
                  pointerEvents: 'none',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
                }}>
                  <div style={{ fontWeight: 600, marginBottom: 4, color: '#94a3b8' }}>{d.key}</div>
                  <div style={{ color: '#34d399' }}>수입 +{fmt(d.income)}원</div>
                  <div style={{ color: '#f87171' }}>지출 -{fmt(d.expense)}원</div>
                  <div style={{ color: d.income - d.expense >= 0 ? '#60a5fa' : '#c084fc', marginTop: 4 }}>
                    순 {d.income - d.expense >= 0 ? '+' : ''}{fmt(d.income - d.expense)}원
                  </div>
                </div>
              )}

              {/* 바 묶음 */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 2, height: chartH }}>
                <div style={{
                  width: 14,
                  height: incH || 2,
                  background: '#34d399',
                  borderRadius: '3px 3px 0 0',
                  opacity: isDimmed ? 0.25 : 1,
                  transition: 'opacity 0.15s, height 0.3s',
                }} />
                <div style={{
                  width: 14,
                  height: expH || 2,
                  background: '#f87171',
                  borderRadius: '3px 3px 0 0',
                  opacity: isDimmed ? 0.25 : 1,
                  transition: 'opacity 0.15s, height 0.3s',
                }} />
              </div>
              <span style={{
                fontSize: 11,
                color: isSelected ? '#0f172a' : isHovered ? '#374151' : '#9ca3af',
                fontWeight: isSelected || isHovered ? 700 : 400,
              }}>
                {d.label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Y축 힌트 */}
      <div style={{ marginTop: 6, fontSize: 11, color: '#d1d5db', textAlign: 'right' }}>
        최대 {fmtShort(maxVal)}원
      </div>
    </div>
  );
}

// ── 도넛 차트 ────────────────────────────────────────────────

function DonutChart({
  data, selectedCat, onSelect,
}: {
  data: CatPoint[];
  selectedCat: CategoryKey | null;
  onSelect: (k: CategoryKey) => void;
}) {
  const SIZE = 220;
  const CX = SIZE / 2;
  const CY = SIZE / 2;
  const R = 78;
  const CIRC = 2 * Math.PI * R;
  const GAP = 2; // px gap between segments

  const total = data.reduce((s, d) => s + d.amount, 0);

  // 세그먼트 계산
  let cumPct = 0;
  const segments = data.map((d) => {
    const pct = d.amount / total;
    const segLen = Math.max(pct * CIRC - GAP, 0);
    const startDeg = cumPct * 360 - 90;
    cumPct += pct;
    return { ...d, pct, segLen, startDeg };
  });

  const selected = data.find((d) => d.key === selectedCat);

  return (
    <div style={{ position: 'relative', width: SIZE, height: SIZE, flexShrink: 0 }}>
      <svg width={SIZE} height={SIZE} style={{ overflow: 'visible' }}>
        {segments.map((s) => {
          const isSelected = selectedCat === s.key;
          const r = isSelected ? R + 6 : R;
          const circ = 2 * Math.PI * r;
          const segLen = Math.max(s.pct * circ - GAP, 0);
          return (
            <circle
              key={s.key}
              cx={CX}
              cy={CY}
              r={r}
              fill="none"
              stroke={s.color}
              strokeWidth={isSelected ? 30 : 22}
              strokeDasharray={`${segLen} ${circ}`}
              strokeDashoffset={0}
              transform={`rotate(${s.startDeg} ${CX} ${CY})`}
              style={{
                cursor: 'pointer',
                transition: 'r 0.2s, stroke-width 0.2s',
                filter: selectedCat && !isSelected ? 'opacity(0.35)' : 'none',
              }}
              onClick={() => onSelect(s.key)}
            />
          );
        })}
      </svg>

      {/* 중앙 텍스트 */}
      <div style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        pointerEvents: 'none',
      }}>
        {selected ? (
          <>
            <div style={{ fontSize: 11, color: selected.color, fontWeight: 700, marginBottom: 2 }}>
              {selected.label}
            </div>
            <div style={{ fontSize: 17, fontWeight: 700, color: '#111' }}>
              {fmtShort(selected.amount)}원
            </div>
            <div style={{ fontSize: 11, color: '#9ca3af' }}>
              {selected.pct.toFixed(1)}%
            </div>
          </>
        ) : (
          <>
            <div style={{ fontSize: 11, color: '#9ca3af', marginBottom: 2 }}>총 지출</div>
            <div style={{ fontSize: 17, fontWeight: 700, color: '#111' }}>
              {fmtShort(total)}원
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── 카테고리 행 ──────────────────────────────────────────────

function CatRow({
  point, selected, onClick,
}: {
  point: CatPoint;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '8px 10px',
        borderRadius: 8,
        cursor: 'pointer',
        background: selected ? `${point.color}15` : 'transparent',
        border: selected ? `1px solid ${point.color}40` : '1px solid transparent',
        transition: 'background 0.15s',
      }}
    >
      {/* 색상 도트 */}
      <span style={{
        width: 10,
        height: 10,
        borderRadius: '50%',
        background: point.color,
        flexShrink: 0,
      }} />

      {/* 이름 */}
      <span style={{ fontSize: 13, color: '#374151', flex: 1, fontWeight: selected ? 600 : 400 }}>
        {point.label}
      </span>

      {/* 퍼센트 바 */}
      <div style={{ width: 60, height: 4, background: '#f3f4f6', borderRadius: 2, overflow: 'hidden' }}>
        <div style={{
          height: '100%',
          width: `${point.pct}%`,
          background: point.color,
          borderRadius: 2,
        }} />
      </div>

      {/* 금액 */}
      <span style={{ fontSize: 13, fontWeight: 600, color: '#111', minWidth: 64, textAlign: 'right' }}>
        {fmtShort(point.amount)}원
      </span>

      {/* 퍼센트 */}
      <span style={{ fontSize: 12, color: '#9ca3af', minWidth: 36, textAlign: 'right' }}>
        {point.pct.toFixed(1)}%
      </span>

      {/* 건수 */}
      <span style={{ fontSize: 11, color: '#d1d5db' }}>{point.count}건</span>
    </div>
  );
}

// ── 스타일 상수 ──────────────────────────────────────────────

const card: React.CSSProperties = {
  background: '#fff',
  border: '1px solid #e5e7eb',
  borderRadius: 14,
  padding: '20px 24px',
};
const sectionTitle: React.CSSProperties = {
  margin: '0 0 16px',
  fontSize: 15,
  fontWeight: 700,
  color: '#111827',
  letterSpacing: '-0.01em',
};
const th: React.CSSProperties = {
  padding: '8px 10px',
  fontSize: 12,
  fontWeight: 600,
  textAlign: 'left',
  color: '#6b7280',
};
const td: React.CSSProperties = {
  padding: '8px 10px',
  fontSize: 13,
};
const dot: React.CSSProperties = {
  display: 'inline-block',
  width: 8,
  height: 8,
  borderRadius: '50%',
  marginRight: 4,
};
