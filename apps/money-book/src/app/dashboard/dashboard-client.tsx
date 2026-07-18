'use client';

import { useState, useMemo, useCallback, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  resolveCategory,
  findMatchedRule,
  isIncomeCategory,
  type CategoryKey,
  type UserCategoryRule,
} from '@packages/money/domain';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { kstDateInput, periodKey, periodKeyOf, periodLabelOf, periodMonthText, periodRange, recentPeriods, type PeriodLabel } from '@/lib/period';
import {
  buildBankAutoConfig, bankAutoCategory, isBankEnabled,
  type BankDefaultRow, type BankToggleRow,
} from '@/lib/bank-auto';
import { detectInternalTransferIds } from '@/lib/internal-transfer';
import { useCategories } from '../components/categories-context';
import { RuleDialog, type RuleDraft } from '../components/rule-dialog';
import { AddTxDialog, type ManualTxDraft } from '../components/add-tx-dialog';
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
function appliedDate(t: TxRow): string {
  return t.applied_at || t.occurred_at;
}
function compactAppliedDateTime(t: TxRow): string {
  const [, month, day] = (t.applied_at ?? kstDateInput(t.occurred_at)).split('-');
  const time = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(t.occurred_at));
  return `${Number(month)}/${Number(day)} ${time}`;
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
  /** 전체 기간 보기일 때 월평균(= amount / period). 특정 월 선택 시 null. */
  avgMonthly: number | null;
}

// ── 메인 컴포넌트 ───────────────────────────────────────────

export function DashboardClient({
  txs: initialTxs,
  rules: initialRules,
  userId,
  ledgerId,
  bankDefaults = [],
  bankToggles = [],
  autoInternalTransfer = true,
  anchorDay = 1,
}: {
  txs: TxRow[];
  rules: RuleRow[];
  userId: string;
  ledgerId: string;
  bankDefaults?: BankDefaultRow[];
  bankToggles?: BankToggleRow[];
  autoInternalTransfer?: boolean;
  anchorDay?: number;
}) {
  const cats = useCategories();
  const bankAutoCfg = useMemo(() => buildBankAutoConfig(bankDefaults, bankToggles), [bankDefaults, bankToggles]);
  // 거래 목록은 서버 prop을 초기값으로 한 로컬 상태 — 수동 추가 시 즉시 반영하기 위함.
  const [txs, setTxs] = useState<TxRow[]>(initialTxs);
  const [period, setPeriod] = useState(6);
  const [selectedCat, setSelectedCat] = useState<CategoryKey | null>(null);
  const [hoveredMonth, setHoveredMonth] = useState<string | null>(null);
  const [selectedMonth, setSelectedMonth] = useState<string | null>(() =>
    periodKey(periodLabelOf(new Date(), anchorDay)),
  );
  const detailSectionRef = useRef<HTMLElement | null>(null);
  // 상세내역 검색어 (상대처 기준). 카테고리 바뀌면 초기화.
  const [detailSearch, setDetailSearch] = useState('');
  // 규칙: 표시(분류)용 + 상대처 드래그로 새 규칙 생성 시 추가.
  const [localRules, setLocalRules] = useState<RuleRow[]>(initialRules);
  const [busy, setBusy] = useState(false);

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
  // 수동 내역 추가 다이얼로그 열림 여부
  const [addOpen, setAddOpen] = useState(false);

  const supabase = useMemo(() => createSupabaseBrowser(), []);
  const router = useRouter();

  // 카테고리별 월 배정(예산). user_categories.monthly_budget 시드 + 인라인 편집.
  const [budgets, setBudgets] = useState<Record<string, number | null>>(() => {
    const m: Record<string, number | null> = {};
    for (const c of cats.list) m[c.key] = c.monthly_budget ?? null;
    return m;
  });
  const saveBudget = useCallback(
    async (key: string, value: number | null) => {
      const prev = budgets[key] ?? null;
      setBudgets((b) => ({ ...b, [key]: value }));
      const { error } = await supabase
        .from('user_categories')
        .update({ monthly_budget: value })
        .eq('ledger_id', ledgerId)
        .eq('key', key);
      if (error) {
        setBudgets((b) => ({ ...b, [key]: prev }));
        alert(`배정 저장 실패: ${error.message}`);
      } else {
        router.refresh();
      }
    },
    [budgets, supabase, ledgerId, router],
  );

  // 은행 월별 자동분류 토글 — 명시적 변경점만 upsert (앞으로 전파는 표시 계산이 처리)
  const [togglingCell, setTogglingCell] = useState<string | null>(null);
  const toggleBankMonth = useCallback(
    async (bank: string, periodKeyStr: string, nextEnabled: boolean) => {
      const cellId = `${bank}:${periodKeyStr}`;
      setTogglingCell(cellId);
      const { error } = await supabase
        .from('bank_month_toggle')
        .upsert(
          { ledger_id: ledgerId, bank, period_key: periodKeyStr, enabled: nextEnabled, updated_at: new Date().toISOString() },
          { onConflict: 'ledger_id,bank,period_key' },
        );
      setTogglingCell(null);
      if (error) { alert(`적용 설정 실패: ${error.message}`); return; }
      router.refresh();
    },
    [supabase, ledgerId, router],
  );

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

  // 기준일이 변경되면 새 기준일의 현재 월을 기본 선택한다.
  useEffect(() => {
    setSelectedMonth(periodKey(periodLabelOf(new Date(), anchorDay)));
    setSelectedCat(null);
  }, [anchorDay]);

  // 카테고리 상세가 바뀌면 검색어 초기화
  useEffect(() => { setDetailSearch(''); }, [selectedCat]);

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

  // 통합 제외 판정: 카테고리 excluded OR 매칭 룰 excludeFromTotal.
  // 단, 수동 override가 걸린 거래는 규칙(excludeFromTotal)을 무시한다 —
  // 개별 변경이 규칙을 이기는 동작과 일치시킨다.
  const isTxExcluded = useCallback(
    (t: TxRow, cat: CategoryKey) => {
      const manualVal = manual[t.id] !== undefined ? manual[t.id] : t.category;
      const ruleExcluded = manualVal != null
        ? false
        : !!matchedRules[t.id]?.excludeFromTotal;
      return cats.isExcluded(cat) || ruleExcluded;
    },
    [cats, matchedRules, manual],
  );

  // 내 계좌이체 자동 감지 (같은 금액 입출금 쌍)
  const internalIds = useMemo(
    () => (autoInternalTransfer ? detectInternalTransferIds(txs) : new Set<string>()),
    [txs, autoInternalTransfer],
  );

  // 각 거래의 최종 카테고리 (수동 > 규칙 > 내계좌이체 자동 > 은행 월별 자동 > 미분류)
  const effectiveCat = useMemo(() => {
    const m: Record<string, CategoryKey> = {};
    for (const t of txs) {
      const manualVal = manual[t.id] !== undefined ? manual[t.id] : t.category;
      let cat = resolveCategory(
        { counterparty: t.counterparty, memo: t.memo, direction: t.direction, bank: rowBank(t), amount: Number(t.amount) },
        manualVal,
        userRules,
      );
      // 수동/규칙으로 분류 안 된 건에만 자동분류 적용
      if (manualVal == null && !matchedRules[t.id]) {
        if (internalIds.has(t.id) && cats.map['internal']) {
          cat = 'internal' as CategoryKey;
        } else {
          const auto = bankAutoCategory(rowBank(t), periodKeyOf(appliedDate(t), anchorDay), bankAutoCfg);
          if (auto && cats.map[auto]) cat = auto as CategoryKey;
        }
      }
      m[t.id] = cat;
    }
    return m;
  }, [txs, manual, userRules, matchedRules, internalIds, bankAutoCfg, cats, anchorDay]);

  // 카테고리 변경 (DB 저장 + 로컬 반영)
  const setCategory = useCallback(async (id: string, next: CategoryKey) => {
    const prev = manual[id];
    setManual((m) => ({ ...m, [id]: next }));
    const { error } = await supabase.from('transactions').update({ category: next }).eq('id', id);
    if (error) {
      setManual((m) => ({ ...m, [id]: prev }));
      alert(`카테고리 저장 실패: ${error.message}`);
    } else {
      // 다른 페이지(내역수집 등)의 Router Cache를 무효화해 최신 분류를 반영.
      router.refresh();
    }
  }, [supabase, manual, router]);

  // 항목별 메모 저장 (transactions.user_note)
  const saveNote = useCallback(async (id: string) => {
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
  }, [supabase, notes, router]);

  // 적용일은 원본 거래 시각을 유지한 채, 대시보드 집계에 사용할 날짜만 바꾼다.
  const saveAppliedDate = useCallback(async (id: string, nextDate: string) => {
    const previous = appliedDates[id];
    setAppliedDates((dates) => ({ ...dates, [id]: nextDate }));
    setTxs((rows) => rows.map((row) => row.id === id ? { ...row, applied_at: nextDate || null } : row));
    const { error } = await supabase
      .from('transactions')
      .update({ applied_at: nextDate || null })
      .eq('id', id);
    if (error) {
      setAppliedDates((dates) => ({ ...dates, [id]: previous }));
      setTxs((rows) => rows.map((row) => row.id === id ? { ...row, applied_at: previous ?? null } : row));
      alert(`적용일 저장 실패: ${error.message}`);
    } else {
      router.refresh();
    }
  }, [supabase, router, appliedDates]);

  // 수동 내역 추가 (DB insert + 로컬 상태 반영)
  const addManualTx = useCallback(async (draft: ManualTxDraft) => {
    setBusy(true);
    const rawHash = `manual:${crypto.randomUUID()}`;
    const occurredAtIso = new Date(draft.occurredAt).toISOString();
    const { data, error } = await supabase
      .from('transactions')
      .insert({
        user_id: userId,
        ledger_id: ledgerId,
        occurred_at: occurredAtIso,
        amount: draft.amount,
        direction: draft.direction,
        counterparty: draft.counterparty || null,
        category: draft.category,
        source: 'manual',
        raw_hash: rawHash,
        user_note: draft.memo || null,
      })
      .select('id, user_id, occurred_at, applied_at, amount, direction, counterparty, memo, source, category, user_note, accounts(bank)')
      .single();
    setBusy(false);
    if (error || !data) { alert(`내역 추가 실패: ${error?.message}`); return; }
    const row = data as unknown as TxRow;
    setTxs((rows) => [row, ...rows]);
    setManual((m) => ({ ...m, [row.id]: row.category }));
    setNotes((m) => ({ ...m, [row.id]: row.user_note ?? '' }));
    setAddOpen(false);
    router.refresh();
  }, [supabase, userId, ledgerId, router]);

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
    setLocalRules((rs) => [data as RuleRow, ...rs]);
    setRuleDialogOpen(false);
    setDragSel(null);
    router.refresh();
  }

  // 선택 기간: 기준일 월 라벨은 과거→현재 순.
  const periodLabels = useMemo<PeriodLabel[]>(
    () => recentPeriods(period, anchorDay).reverse(),
    [period, anchorDay],
  );

  // 선택 기간 필터
  const periodTxs = useMemo(() => {
    const cutoff = kstDateInput(periodRange(periodLabels[0], anchorDay).start);
    return txs.filter((t) => appliedDate(t) >= cutoff);
  }, [txs, periodLabels, anchorDay]);

  // 월별 집계
  const monthlyData = useMemo((): MonthPoint[] => {
    const map = new Map<string, MonthPoint>();
    for (const label of periodLabels) {
      const key = periodKey(label);
      map.set(key, { key, label: periodMonthText(label), income: 0, expense: 0 });
    }
    for (const t of periodTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat)) continue;
      const m = map.get(periodKeyOf(appliedDate(t), anchorDay));
      if (!m) continue;
      const amt = Number(t.amount);
      // 단순 합산: 입금(+) / 출금(-). 수입은 income, 그 외는 expense(출금이 +).
      const signed = t.direction === 'in' ? amt : -amt;
      if (isIncomeCategory(cat)) m.income += signed;
      else m.expense += -signed;
    }
    return Array.from(map.values());
  }, [periodTxs, effectiveCat, periodLabels, isTxExcluded, anchorDay]);

  // 카테고리 집계 대상: 선택 월 or 전체 기간
  const catTxs = useMemo(() => {
    if (!selectedMonth) return periodTxs;
    return periodTxs.filter((t) => periodKeyOf(appliedDate(t), anchorDay) === selectedMonth);
  }, [periodTxs, selectedMonth, anchorDay]);

  // 카테고리별 지출 집계 — 급여/수입·제외 카테고리 제외, 순지출(출금 +, 입금 -).
  const catData = useMemo((): CatPoint[] => {
    const agg = new Map<CategoryKey, { amount: number; count: number; txs: TxRow[] }>();
    for (const t of catTxs) {
      const cat = effectiveCat[t.id];
      // 지출 집계(단순 합산): 수입/제외 카테고리는 제외. 출금(+)·입금환불(-) 모두 반영.
      if (isTxExcluded(t, cat) || isIncomeCategory(cat)) continue;
      if (!agg.has(cat)) agg.set(cat, { amount: 0, count: 0, txs: [] });
      const c = agg.get(cat)!;
      c.amount += t.direction === 'out' ? Number(t.amount) : -Number(t.amount);
      c.count++;
      c.txs.push(t);
    }
    const total = Array.from(agg.values()).reduce((s, c) => s + c.amount, 0);
    // 전체 기간 보기일 때만 월평균(= 합계 / period) 계산. 특정 월 선택 시 null.
    return cats.list.filter((c) => !c.excluded && agg.has(c.key as CategoryKey))
      .map((c) => {
        const k = c.key as CategoryKey;
        const amount = agg.get(k)!.amount;
        return {
          key: k,
          label: c.label,
          color: c.color,
          amount,
          count: agg.get(k)!.count,
          pct: total > 0 ? (amount / total) * 100 : 0,
          avgMonthly: !selectedMonth && period > 0 ? amount / period : null,
          txList: agg.get(k)!.txs.sort(
            (a, b) => appliedDate(b).localeCompare(appliedDate(a)) || new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime(),
          ),
        };
      })
      .sort((a, b) => b.amount - a.amount);
  }, [catTxs, effectiveCat, isTxExcluded, cats, selectedMonth, period]);

  // 카테고리 배정(예산) 소계 — 배정이 설정된 카테고리들의 합.
  // 비교 기준(전체 기간:월평균 / 월선택:실제)과 같은 잔여 합도 함께 계산.
  const budgetSummary = useMemo(() => {
    let totalBudget = 0;
    let totalRef = 0;
    let anyBudget = false;
    for (const c of catData) {
      const b = budgets[c.key];
      if (b == null) continue;
      anyBudget = true;
      totalBudget += b;
      totalRef += c.avgMonthly != null ? c.avgMonthly : c.amount;
    }
    return { totalBudget, totalRemain: totalBudget - totalRef, anyBudget };
  }, [catData, budgets]);

  // 요약 — 선택 월 있으면 해당 월만, 없으면 전체 기간
  const summary = useMemo(() => {
    let income = 0, expense = 0;
    for (const t of catTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat)) continue;
      const amt = Number(t.amount);
      // 단순 합산: 입금(+) / 출금(-). 입금취소(출금) 등은 그대로 차감됨.
      const signed = t.direction === 'in' ? amt : -amt;
      if (isIncomeCategory(cat)) income += signed;
      else expense += -signed;
    }
    return { income, expense, net: income - expense };
  }, [catTxs, effectiveCat, isTxExcluded]);

  // 수입 집계 — 급여/수입 카테고리 거래만 (순수입: 입금 +, 출금 -)
  const incomePoint = useMemo((): CatPoint | null => {
    const txList: TxRow[] = [];
    let net = 0;
    for (const t of catTxs) {
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat)) continue;
      // 수입 집계(단순 합산): 입금(+) / 출금(-). 입금취소도 포함해 차감.
      if (isIncomeCategory(cat)) {
        txList.push(t);
        net += t.direction === 'in' ? Number(t.amount) : -Number(t.amount);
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
      avgMonthly: !selectedMonth && period > 0 ? net / period : null,
      txList: txList.sort(
        (a, b) => appliedDate(b).localeCompare(appliedDate(a)) || new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime(),
      ),
    };
  }, [catTxs, effectiveCat, isTxExcluded, selectedMonth, period]);

  const toggleCat = useCallback(
    (key: CategoryKey) => setSelectedCat((prev) => (prev === key ? null : key)),
    [],
  );

  const selectedPoint =
    catData.find((c) => c.key === selectedCat) ??
    (selectedCat === 'salary' ? incomePoint : null) ??
    null;

  // 카테고리를 누르면 화면 아래의 상세 내역으로 바로 이동해 선택 결과가 명확히 보이게 한다.
  useEffect(() => {
    if (!selectedPoint) return;
    const timer = window.setTimeout(() => {
      detailSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [selectedPoint]);

  // 히어로: 이번 달 배정 대비 남은 예산
  const hero = useMemo(() => {
    const now = new Date();
    const label = periodLabelOf(now, anchorDay);
    const key = periodKey(label);
    let expense = 0;
    for (const t of txs) {
      if (periodKeyOf(appliedDate(t), anchorDay) !== key) continue;
      const cat = effectiveCat[t.id];
      if (isTxExcluded(t, cat) || isIncomeCategory(cat)) continue;
      expense += t.direction === 'out' ? Number(t.amount) : -Number(t.amount);
    }
    const totalBudget = Object.values(budgets).reduce<number>((s, b) => s + (b ?? 0), 0);
    return {
      month: label.month, expense, totalBudget,
      remaining: totalBudget - expense,
      pct: totalBudget > 0 ? Math.min(100, (expense / totalBudget) * 100) : 0,
      over: totalBudget > 0 && expense > totalBudget,
      hasBudget: totalBudget > 0,
    };
  }, [txs, effectiveCat, isTxExcluded, budgets, anchorDay]);

  return (
    <div style={{ display: 'grid', gap: 20 }}>

      {/* 임시 숨김: 상단 남은 예산 히어로 카드
      <section
        style={{
          border: `2px solid ${hero.over ? '#fecaca' : '#bbf7d0'}`,
          background: hero.over ? '#fef2f2' : '#f0fdf4',
          borderRadius: 14,
          padding: '18px 22px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <span style={{ fontSize: 13, color: '#6b7280' }}>
            {hero.hasBudget ? '이번 달 남은 예산' : '이번 달 지출'}
            <span title={hero.hasBudget ? '이번 달 배정 합계에서 지금까지 지출을 뺀 값' : '이번 달(기준일 기준) 총 지출'} style={{ marginLeft: 5, cursor: 'help', color: '#9ca3af' }}>ⓘ</span>
          </span>
          <span style={{ fontSize: 12, color: '#6b7280' }}>
            {hero.month}월
          </span>
        </div>
        <div style={{ fontSize: 34, fontWeight: 800, lineHeight: 1.15, color: hero.hasBudget ? (hero.over ? '#dc2626' : '#15803d') : '#111', marginTop: 2 }}>
          {hero.hasBudget
            ? `${hero.remaining >= 0 ? '＋' : '－'}${fmtShort(Math.abs(hero.remaining))}원`
            : `${fmtShort(hero.expense)}원`}
        </div>
        {hero.hasBudget && (
          <>
            <div style={{ height: 10, background: '#e5e7eb', borderRadius: 6, overflow: 'hidden', marginTop: 10 }}>
              <div style={{ width: `${hero.pct}%`, height: '100%', background: hero.over ? '#dc2626' : '#16a34a', borderRadius: 6 }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#6b7280', marginTop: 5 }}>
              <span>지출 {fmtShort(hero.expense)}원</span>
              <span>배정 {fmtShort(hero.totalBudget)}원</span>
            </div>
          </>
        )}
        {!hero.hasBudget && (
          <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 6 }}>
            카테고리에 <b>배정(예산)</b>을 설정하면 "남은 예산"이 여기 크게 표시됩니다.
          </div>
        )}
      </section>
      */}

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

      {/* 임시 숨김: 상단 수입 합계·지출 합계·순수익 요약 카드
      {(() => {
        const monthLabel = selectedMonth
          ? monthlyData.find((m) => m.key === selectedMonth)?.label ?? selectedMonth
          : null;
        // 전체 기간 보기일 때만 월평균 표시 (= 합계 / period)
        const avg = !selectedMonth && period > 0;
        return (
          <div className="mb-summary-grid">
            <SummaryCard label="수입 합계" sub={monthLabel} value={summary.income} color="#059669" sign="+"
              avgMonthly={avg ? summary.income / period : null} />
            <SummaryCard label="지출 합계" sub={monthLabel} value={summary.expense} color="#dc2626" sign="-"
              avgMonthly={avg ? summary.expense / period : null} />
            <SummaryCard
              label="순수익"
              sub={monthLabel}
              value={Math.abs(summary.net)}
              color={summary.net >= 0 ? '#2563eb' : '#9333ea'}
              sign={summary.net >= 0 ? '+' : '-'}
              avgMonthly={avg ? Math.abs(summary.net) / period : null}
            />
          </div>
        );
      })()}
      */}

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

        {/* 임시 숨김: 은행 월별 자동분류 토글
        {bankDefaults.length > 0 && (
          <div style={{ marginTop: 16, borderTop: '1px solid #f1f5f9', paddingTop: 12 }}>
            <div style={{ fontSize: 12, color: '#6b7280', marginBottom: 8 }}>
              은행 월별 자동분류 — 체크한 달부터 해당 은행 거래를 기본 카테고리로 분류합니다 (앞으로 전파, 되돌리기 자유)
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr>
                    <th style={{ padding: '4px 8px', textAlign: 'left', color: '#9ca3af', fontWeight: 600, whiteSpace: 'nowrap' }}>은행 → 카테고리</th>
                    {monthlyData.map((mp) => (
                      <th key={mp.key} style={{ padding: '4px 6px', color: '#9ca3af', fontWeight: 600, whiteSpace: 'nowrap' }}>{mp.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bankDefaults.map((bd) => (
                    <tr key={bd.bank}>
                      <td style={{ padding: '4px 8px', whiteSpace: 'nowrap', color: '#374151' }}>
                        {bankLabel(bd.bank)} → {cats.getMeta(bd.category_key).label}
                      </td>
                      {monthlyData.map((mp) => {
                        const on = isBankEnabled(bd.bank, mp.key, bankAutoCfg);
                        const cellId = `${bd.bank}:${mp.key}`;
                        return (
                          <td key={mp.key} style={{ padding: '4px 6px', textAlign: 'center' }}>
                            <input
                              type="checkbox"
                              checked={on}
                              disabled={togglingCell === cellId}
                              onChange={() => toggleBankMonth(bd.bank, mp.key, !on)}
                              style={{ cursor: 'pointer' }}
                            />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        */}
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
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#059669', whiteSpace: 'nowrap' }}>
                      +{fmtShort(incomePoint.amount)}원
                    </span>
                    {incomePoint.avgMonthly != null && (
                      <span style={{ fontSize: 11, color: '#9ca3af', whiteSpace: 'nowrap' }}>
                        월평균 +{fmtShort(incomePoint.avgMonthly)}원
                      </span>
                    )}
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
                  budget={budgets[c.key] ?? null}
                  onSaveBudget={(v) => saveBudget(c.key, v)}
                />
              ))}

              {/* ── 배정(예산) 소계 ── */}
              {budgetSummary.anyBudget && (
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '10px 10px 2px',
                    marginTop: 4,
                    borderTop: '1px solid #e5e7eb',
                  }}
                >
                  <span style={{ fontSize: 13, fontWeight: 700, color: '#374151', flex: 1 }}>
                    배정 소계
                  </span>
                  <span style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', minWidth: 96 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: '#111', whiteSpace: 'nowrap' }}>
                      {fmtShort(budgetSummary.totalBudget)}원
                    </span>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 600,
                      whiteSpace: 'nowrap',
                      color: budgetSummary.totalRemain >= 0 ? '#059669' : '#dc2626',
                    }}>
                      {budgetSummary.totalRemain >= 0 ? '잔여 +' : '초과 -'}
                      {fmtShort(Math.abs(budgetSummary.totalRemain))}원
                    </span>
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* ── 카테고리 세부 거래 ── */}
      {selectedPoint && (
        <section ref={detailSectionRef} style={{ ...card, borderTop: `3px solid ${selectedPoint.color}` }}>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <button
                onClick={() => setAddOpen(true)}
                style={{
                  padding: '6px 12px',
                  borderRadius: 7,
                  border: 'none',
                  background: '#0f172a',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                }}
              >
                ➕ 내역 추가
              </button>
              <button
                onClick={() => setSelectedCat(null)}
                style={{ background: 'none', border: 'none', fontSize: 18, cursor: 'pointer', color: '#9ca3af' }}
              >
                ✕
              </button>
            </div>
          </div>

          {/* 상세내역 검색바 (상대처 기준) */}
          {(() => {
            const q = detailSearch.trim().toLowerCase();
            const matched = q
              ? selectedPoint.txList.filter((t) => (t.counterparty ?? '').toLowerCase().includes(q))
              : selectedPoint.txList;
            return (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <div style={{ position: 'relative', flex: 1, maxWidth: 280 }}>
                  <span style={{
                    position: 'absolute', left: 9, top: '50%', transform: 'translateY(-50%)',
                    fontSize: 14, color: '#9ca3af', pointerEvents: 'none',
                  }}>🔍</span>
                  <input
                    type="text"
                    placeholder="상대처 검색…"
                    value={detailSearch}
                    onChange={(e) => setDetailSearch(e.target.value)}
                    style={{
                      width: '100%', boxSizing: 'border-box',
                      padding: '7px 10px 7px 30px',
                      border: '1px solid #e5e7eb', borderRadius: 8,
                      fontSize: 13, background: '#fff', outline: 'none',
                    }}
                  />
                </div>
                {detailSearch && (
                  <button
                    onClick={() => setDetailSearch('')}
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: '#9ca3af', fontSize: 13,
                    }}
                  >✕ 초기화</button>
                )}
                <span style={{ fontSize: 12, color: '#9ca3af', marginLeft: 'auto' }}>
                  {q
                    ? `${matched.length} / ${selectedPoint.txList.length}건`
                    : `${selectedPoint.txList.length}건`}
                </span>
              </div>
            );
          })()}

          <table className="mb-table-card" style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #f3f4f6', color: '#6b7280' }}>
                <th style={th}>일시</th>
                <th style={th}>상대처</th>
                <th style={{ ...th, textAlign: 'right' }}>금액</th>
                <th style={th}>출처</th>
                <th style={th}>카테고리</th>
                <th style={th}>메모</th>
              </tr>
            </thead>
            <tbody>
              {selectedPoint.txList
                .filter((t) => {
                  const q = detailSearch.trim().toLowerCase();
                  return !q || (t.counterparty ?? '').toLowerCase().includes(q);
                })
                .map((t) => {
                const curCat = effectiveCat[t.id];
                const meta = cats.getMeta(curCat);
                return (
                  <tr
                    key={t.id}
                    style={{
                      borderBottom: '1px solid #f9fafb',
                      background: 'transparent',
                    }}
                  >
                    <td data-label="일시" style={{ ...td, color: '#6b7280', whiteSpace: 'nowrap' }}>
                      <div>{compactAppliedDateTime(t)}</div>
                      <label style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginTop: 4, fontSize: 11, color: '#6b7280' }}>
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
                      style={{ ...td, cursor: 'text' }}
                      onMouseUp={(e) => handleCounterpartyMouseUp(t, e)}
                    >
                      {t.counterparty ?? '-'}
                    </td>
                    <td data-label="금액" style={{
                      ...td, textAlign: 'right', fontWeight: 600,
                      color: t.direction === 'in' ? '#059669' : '#dc2626',
                    }}>
                      {t.direction === 'in' ? '+' : '-'}{fmt(Number(t.amount))}
                    </td>
                    <td data-label="출처" style={{ ...td, color: '#9ca3af', whiteSpace: 'nowrap' }}>
                      {t.source === 'manual' ? '직접입력' : bankLabel(rowBank(t))}
                    </td>
                    <td data-label="카테고리" style={{ ...td, whiteSpace: 'nowrap' }}>
                      <select
                        value={curCat}
                        onChange={(e) => {
                          const nextCat = e.target.value as CategoryKey;
                          if (nextCat !== effectiveCat[t.id]) {
                            void setCategory(t.id, nextCat);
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
                        {cats.list.map((c) => (
                          <option key={c.key} value={c.key}>{c.label}</option>
                        ))}
                      </select>
                    </td>
                    <td data-label="메모" style={{ ...td, minWidth: 140 }}>
                      {editingNote === t.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={notes[t.id] ?? ''}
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
                            fontSize: 13, color: notes[t.id] ? '#374151' : '#cbd5e1',
                            padding: '4px 2px', textAlign: 'left', width: '100%',
                          }}
                        >
                          {notes[t.id] ? notes[t.id] : '메모 +'}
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

      {/* ── 수동 내역 추가 다이얼로그 (조건부 마운트) ── */}
      {addOpen && (
        <AddTxDialog
          open
          initialCategory={(selectedPoint?.key ?? 'etc') as CategoryKey}
          onCancel={() => setAddOpen(false)}
          onSave={addManualTx}
          busy={busy}
        />
      )}
    </div>
  );
}

// ── 요약 카드 ───────────────────────────────────────────────

function SummaryCard({
  label, sub, value, color, sign, avgMonthly,
}: { label: string; sub?: string | null; value: number; color: string; sign: string; avgMonthly?: number | null }) {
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
        {/* 값이 음수면 부호 하드코딩(+/-) 대신 실제 부호를 따라 '+−' 중복 표기를 방지 */}
        {value < 0 ? '-' : sign}{fmtShort(Math.abs(value))}
        <span style={{ fontSize: 13, fontWeight: 400, marginLeft: 2 }}>원</span>
      </p>
      <p style={{ margin: '4px 0 0', fontSize: 12, color: '#d1d5db' }}>
        {fmt(value)}원
      </p>
      {avgMonthly != null && (
        <p style={{ margin: '2px 0 0', fontSize: 12, fontWeight: 600, color: '#6b7280' }}>
          월평균 {value < 0 ? '-' : sign}{fmtShort(Math.abs(avgMonthly))}원
        </p>
      )}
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

      {/* 월별 금액 요약 — 막대 높이만으로는 정확한 금액을 알기 어려워 함께 표시한다. */}
      <div style={{
        display: 'flex', gap: 6, marginTop: 10, overflowX: 'auto', paddingBottom: 2,
      }}>
        {data.map((d) => {
          const isSelected = selectedMonth === d.key;
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => onSelect(d.key)}
              style={{
                flex: '1 0 108px', minWidth: 108, textAlign: 'left',
                padding: '7px 8px', borderRadius: 8,
                border: isSelected ? '1px solid #0f172a' : '1px solid #e5e7eb',
                background: isSelected ? '#f8fafc' : '#fff', cursor: 'pointer',
              }}
            >
              <div style={{ fontSize: 11, fontWeight: 700, color: '#475569', marginBottom: 4 }}>{d.label}</div>
              <div style={{ fontSize: 10.5, color: '#059669', whiteSpace: 'nowrap' }}>수입 +{fmt(d.income)}</div>
              <div style={{ fontSize: 10.5, color: '#dc2626', whiteSpace: 'nowrap', marginTop: 2 }}>지출 -{fmt(d.expense)}</div>
            </button>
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
            <div style={{ fontSize: 11, color: '#475569', fontWeight: 700, marginBottom: 2 }}>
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
  point, selected, onClick, budget, onSaveBudget,
}: {
  point: CatPoint;
  selected: boolean;
  onClick: () => void;
  budget: number | null;
  onSaveBudget: (value: number | null) => void;
}) {
  // 비교 기준: 전체 기간 보기면 월평균, 특정 월 보기면 그 달 실제 지출.
  const reference = point.avgMonthly != null ? point.avgMonthly : point.amount;
  const remain = budget != null ? budget - reference : null;

  const [draft, setDraft] = useState<string>(budget != null ? String(budget) : '');
  useEffect(() => {
    setDraft(budget != null ? String(budget) : '');
  }, [budget]);

  const commit = () => {
    const digits = draft.replace(/[^0-9]/g, '');
    const val = digits === '' ? null : Number(digits);
    if (val !== (budget ?? null)) onSaveBudget(val);
  };

  const hasBudget = budget != null && budget > 0;
  const barPct = hasBudget ? Math.min(100, (reference / budget!) * 100) : point.pct;
  const over = hasBudget && reference > budget!;
  const [editing, setEditing] = useState(false);

  return (
    <div
      onClick={onClick}
      style={{
        display: 'grid',
        gap: 6,
        padding: '10px 12px',
        borderRadius: 10,
        cursor: 'pointer',
        background: selected ? '#f1f5f9' : '#fafafa',
        border: selected ? '1px solid #64748b' : '1px solid #f0f0f0',
        transition: 'background 0.15s',
      }}
    >
      {/* 윗줄: 도트 · 이름 · 사용/배정 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <span style={{
          width: 15, height: 15, borderRadius: '50%', background: point.color,
          flexShrink: 0, boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)',
        }} />
        <span style={{ fontSize: 14, color: '#1f2937', flex: 1, fontWeight: selected ? 700 : 500 }}>
          {point.label}
        </span>
        <span style={{ fontSize: 14, fontWeight: 700, color: '#111', whiteSpace: 'nowrap' }}>
          {fmtShort(point.amount)}원
        </span>
        {hasBudget && (
          <span style={{ fontSize: 12, color: '#9ca3af', whiteSpace: 'nowrap' }}>
            / {fmtShort(budget!)}
          </span>
        )}
      </div>

      {/* 진행바: 배정 있으면 배정 대비, 없으면 전체 비중(옅게) */}
      <div style={{ height: hasBudget ? 8 : 5, background: '#eceef1', borderRadius: 5, overflow: 'hidden' }}>
        <div style={{
          height: '100%',
          width: `${barPct}%`,
          background: over ? '#dc2626' : '#64748b',
          opacity: hasBudget ? 1 : 0.45,
          borderRadius: 5,
        }} />
      </div>

      {/* 아랫줄: 남음/초과(또는 비중) · 건수 · 배정 편집 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}>
        {hasBudget && remain != null ? (
          <span style={{ fontWeight: 700, color: remain >= 0 ? '#059669' : '#dc2626', whiteSpace: 'nowrap' }}>
            {remain >= 0 ? `남 ${fmtShort(remain)}원` : `초과 ${fmtShort(-remain)}원`}
          </span>
        ) : (
          <span style={{ color: '#9ca3af', whiteSpace: 'nowrap' }}>비중 {point.pct.toFixed(0)}%</span>
        )}
        {point.avgMonthly != null && (
          <span style={{ color: '#9ca3af', whiteSpace: 'nowrap' }}>· 월평균 {fmtShort(point.avgMonthly)}원</span>
        )}
        <span style={{ color: '#d1d5db', whiteSpace: 'nowrap' }}>· {point.count}건</span>
        <span style={{ flex: 1 }} />
        {/* 배정 편집: 값이 있으면 클릭 시 편집, 없으면 "배정 추가" 링크 */}
        <span onClick={(e) => e.stopPropagation()} style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          {editing || hasBudget ? (
            <>
              <input
                type="text"
                inputMode="numeric"
                placeholder="배정"
                autoFocus={editing && !hasBudget}
                value={draft ? Number(draft).toLocaleString('ko-KR') : ''}
                onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, ''))}
                onBlur={() => { commit(); setEditing(false); }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  else if (e.key === 'Escape') {
                    setDraft(budget != null ? String(budget) : '');
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                style={{
                  width: 74, padding: '2px 6px', border: '1px solid #e5e7eb',
                  borderRadius: 6, fontSize: 11.5, textAlign: 'right', outline: 'none', background: '#fff',
                }}
              />
              <span style={{ color: '#9ca3af' }}>원</span>
            </>
          ) : (
            <button
              onClick={() => setEditing(true)}
              style={{
                border: '1px dashed #d1d5db', background: 'transparent', color: '#9ca3af',
                borderRadius: 6, fontSize: 11, padding: '2px 8px', cursor: 'pointer',
              }}
            >
              + 배정
            </button>
          )}
        </span>
      </div>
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
  width: 12,
  height: 12,
  borderRadius: '50%',
  marginRight: 5,
  flexShrink: 0,
  boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.08)',
};
