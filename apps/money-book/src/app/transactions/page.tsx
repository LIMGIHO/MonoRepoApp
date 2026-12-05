import { createSupabaseServer } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import Link from 'next/link';
import { DashboardLinkLabel } from '../components/dashboard-link-label';
import { CollectSection } from '../components/collect-section';
import { FilterBar } from '../components/filter-bar';
import { CategoriesProvider, type UserCategory } from '../components/categories-context';
import { SettingsModal } from '../components/settings-modal';
import { LedgerCookieSync, LEDGER_COOKIE } from '../components/ledger-cookie-sync';
import { kstDateInput, periodLabelOf, periodRange } from '@/lib/period';
import {
  TransactionList,
  type TxRow,
  type RuleRow,
} from '../components/transaction-list';

// cookies() 의존이라 자동으로 동적 렌더된다(force-dynamic 불필요). effManual 해결로
// 카테고리 stale 방지용 force-dynamic 제거 → 이동 시 SSR 왕복 제거.

export default async function Home(props: {
  searchParams: Promise<{ from?: string; to?: string; bank?: string; ledger?: string }>;
}) {
  const { from: requestedFrom = '', to: requestedTo = '', bank = '', ledger = '' } = await props.searchParams;

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // ── 프로필 upsert + 가계부 목록 (서로 독립 → 병렬 실행) ──
  const [, { data: memberRows }] = await Promise.all([
    supabase.from('profiles').upsert(
      { id: user.id, email: user.email!, updated_at: new Date().toISOString() },
      { onConflict: 'id' },
    ),
    supabase
      .from('ledger_members')
      .select('ledger_id, role, ledgers(id, name, created_by, auto_internal_transfer, anchor_day)')
      .eq('user_id', user.id),
  ]);

  type LedgerInfo = {
    id: string; name: string; role: string; isOwn: boolean; autoInternalTransfer: boolean; anchorDay: number;
  };
  const myLedgers: LedgerInfo[] = (memberRows ?? []).map((r) => {
    const l = (Array.isArray(r.ledgers) ? r.ledgers[0] : r.ledgers) as
      | { id: string; name: string; created_by: string; auto_internal_transfer?: boolean; anchor_day?: number }
      | null;
    return {
      id: r.ledger_id as string,
      name: l?.name ?? '가계부',
      role: r.role as string,
      isOwn: l?.created_by === user.id,
      autoInternalTransfer: l?.auto_internal_transfer ?? true,
      anchorDay: l?.anchor_day ?? 1,
    };
  });
  myLedgers.sort((a, b) =>
    a.isOwn === b.isOwn ? a.name.localeCompare(b.name) : a.isOwn ? -1 : 1,
  );
  if (myLedgers.length === 0) {
    const { data: newLid } = await supabase.rpc('ensure_default_ledger');
    if (newLid) {
      myLedgers.push({ id: newLid as string, name: '내 가계부', role: 'owner', isOwn: true, autoInternalTransfer: true, anchorDay: 1 });
    }
  }
  const savedLedger = (await cookies()).get(LEDGER_COOKIE)?.value;

  // 가계부별 거래 건수 집계 → 비어있는 내 가계부 대신 데이터 있는 가계부를 기본으로.
  const ledgerCounts = new Map<string, number>();
  if (myLedgers.length > 1) {
    const { data: countRows } = await supabase
      .from('transactions')
      .select('ledger_id')
      .in('ledger_id', myLedgers.map((l) => l.id));
    for (const r of countRows ?? []) {
      const id = (r as { ledger_id: string }).ledger_id;
      ledgerCounts.set(id, (ledgerCounts.get(id) ?? 0) + 1);
    }
  }
  // 기본 가계부: 거래 가장 많은 가계부 → 없으면 내 소유 → 첫 번째
  const defaultLedger =
    (myLedgers.length > 1 &&
      [...myLedgers]
        .map((l) => ({ l, n: ledgerCounts.get(l.id) ?? 0 }))
        .sort((a, b) => b.n - a.n)
        .find((x) => x.n > 0)?.l) ||
    myLedgers.find((l) => l.isOwn) ||
    myLedgers[0];
  // 사용자가 선택한 가계부는 거래가 아직 없어도 유지한다.
  const savedValid =
    savedLedger &&
    myLedgers.some((l) => l.id === savedLedger) &&
    true;
  const currentLedger =
    (ledger && myLedgers.find((l) => l.id === ledger)) ||
    (savedValid && myLedgers.find((l) => l.id === savedLedger)) ||
    defaultLedger;
  const currentLedgerId = currentLedger?.id ?? '';
  const anchorDay = currentLedger?.anchorDay ?? 1;

  // 기본 조회 범위: 현재 기준일-월 1개 구간. 직접 입력한 날짜가 있으면 그 값을 사용한다.
  const defaultRange = periodRange(periodLabelOf(new Date(), anchorDay), anchorDay);
  const from = /^\d{4}-\d{2}-\d{2}$/.test(requestedFrom) ? requestedFrom : kstDateInput(defaultRange.start);
  const to = /^\d{4}-\d{2}-\d{2}$/.test(requestedTo)
    ? requestedTo
    : kstDateInput(new Date(new Date(defaultRange.end).getTime() - 1));

  // ── 멤버 이메일 · 은행 계좌 · 규칙 · 카테고리 (모두 거래 조회와 독립 → 병렬 실행) ──
  const [
    { data: memberUsers },
    accsRes,
    { data: ruleData },
    { data: catData },
    { data: bankDefData },
    { data: bankTogData },
  ] = await Promise.all([
    supabase
      .from('ledger_members')
      .select('user_id, profiles(email)')
      .eq('ledger_id', currentLedgerId),
    bank
      ? supabase
          .from('accounts')
          .select('id')
          .eq('ledger_id', currentLedgerId)
          .eq('bank', bank)
      : Promise.resolve({ data: null as { id: string }[] | null }),
    supabase
      .from('category_rules')
      .select('id, pattern, match_field, match_type, category_key, enabled, priority, amount_min, amount_max, exclude_from_total')
      .eq('ledger_id', currentLedgerId)
      .order('priority', { ascending: false }),
    supabase
      .from('user_categories')
      .select('key, label, color, excluded, sort_order, monthly_budget')
      .eq('ledger_id', currentLedgerId)
      .order('sort_order', { ascending: true }),
    supabase
      .from('bank_category_default')
      .select('bank, category_key')
      .eq('ledger_id', currentLedgerId),
    supabase
      .from('bank_month_toggle')
      .select('bank, period_key, enabled')
      .eq('ledger_id', currentLedgerId),
  ]);
  const bankDefaults = (bankDefData ?? []) as { bank: string; category_key: string }[];
  const bankToggles = (bankTogData ?? []) as { bank: string; period_key: string; enabled: boolean }[];

  const ownerEmails: Record<string, string> = Object.fromEntries(
    (memberUsers ?? []).map((m) => {
      const p = (Array.isArray(m.profiles) ? m.profiles[0] : m.profiles) as
        | { email: string }
        | null;
      return [m.user_id as string, p?.email ?? ''];
    }),
  );

  // ── 은행 필터: account_id 목록으로 변환 ──
  const accountIds: string[] | null = bank
    ? ((accsRes.data ?? []) as { id: string }[]).map((a) => a.id)
    : null;

  // ── 거래 조회 (입력한 날짜 범위) ──
  // Supabase 는 요청당 기본 1000건 상한이 있어, range 로 페이지네이션해 모두 가져온다.
  const dateRange = {
    start: new Date(`${from}T00:00:00+09:00`).toISOString(),
    end: new Date(new Date(`${to}T00:00:00+09:00`).getTime() + 24 * 60 * 60 * 1000).toISOString(),
  };

  const PAGE = 1000;
  const txs: TxRow[] = [];
  let error: { message: string } | null = null;
  for (let offset = 0; ; offset += PAGE) {
    let q = supabase
      .from('transactions')
      .select('id, user_id, occurred_at, applied_at, amount, direction, counterparty, memo, source, category, user_note, accounts(bank)')
      .eq('ledger_id', currentLedgerId)
      .order('occurred_at', { ascending: false })
      .range(offset, offset + PAGE - 1);
    q = q.or(
      `and(applied_at.gte.${from},applied_at.lte.${to}),and(applied_at.is.null,occurred_at.gte.${dateRange.start},occurred_at.lt.${dateRange.end})`,
    );
    if (accountIds !== null) {
      q = accountIds.length === 0
        ? q.in('account_id', ['00000000-0000-0000-0000-000000000000'])
        : q.in('account_id', accountIds);
    }
    const { data, error: e } = await q;
    if (e) { error = e; break; }
    txs.push(...((data ?? []) as unknown as TxRow[]));
    if (!data || data.length < PAGE) break; // 마지막 페이지
  }

  const rules = (ruleData ?? []) as unknown as RuleRow[];
  const categories = (catData ?? []) as UserCategory[];

  return (
    <CategoriesProvider list={categories}>
      <LedgerCookieSync ledgerId={currentLedgerId} />
      {/* ── 상단 네비게이션 ── */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        background: '#0f172a',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div className="mb-header-inner" style={{
          padding: '0 28px',
          height: 56,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}>
          {/* 로고 + 앱명 + 네비게이션 */}
          <div className="mb-header-left" style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
              <span style={{ fontSize: 22 }}>💰</span>
              <span style={{
                fontSize: 18,
                fontWeight: 700,
                color: '#f8fafc',
                letterSpacing: '-0.02em',
              }}>
                <span className="mb-brand-text">가계부</span>
              </span>
            </Link>
            <nav className="mb-nav" style={{ display: 'flex', gap: 2 }}>
              <Link href={`/dashboard?ledger=${currentLedgerId}`} style={navLink}><DashboardLinkLabel /></Link>
              <Link href={`/transactions?ledger=${currentLedgerId}`} prefetch={false} style={{ ...navLink, ...navLinkActive }}><span className="mb-nav-full">거래내역수집</span><span className="mb-nav-compact">거래내역</span></Link>
            </nav>
          </div>

          {/* 가계부 선택 + 사용자 + 로그아웃 */}
          <div className="mb-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {myLedgers.length > 1 && (
              <div className="mb-ledger-switcher" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {myLedgers.map((l) => {
                  const active = l.id === currentLedgerId;
                  const qs = new URLSearchParams({ ledger: l.id });
                  qs.set('from', from);
                  qs.set('to', to);
                  if (bank) qs.set('bank', bank);
                  return (
                    <Link
                      key={l.id}
                      href={`/transactions?${qs.toString()}`}
                      prefetch={false}
                      style={{
                        padding: '5px 12px',
                        borderRadius: 7,
                        fontSize: 13,
                        textDecoration: 'none',
                        fontWeight: 600,
                        color: active ? '#0f172a' : '#cbd5e1',
                        background: active ? '#f1f5f9' : 'rgba(255,255,255,0.08)',
                        border: '1px solid rgba(255,255,255,0.12)',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {l.name} · {l.anchorDay}일
                      {!l.isOwn && (
                        <span style={{ marginLeft: 5, fontSize: 11, opacity: 0.7 }}>공유</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
            <SettingsModal
              userId={user.id}
              ledgerId={currentLedgerId}
              canEdit={!!currentLedger?.isOwn}
              bankDefaults={bankDefaults}
              autoInternalTransfer={currentLedger?.autoInternalTransfer ?? true}
              rules={(ruleData ?? []) as RuleRow[]}
              anchorDay={currentLedger?.anchorDay ?? 1}
            />
            <form className="mb-header-signout" action="/auth/signout" method="post" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span className="mb-hide-mobile" style={{ fontSize: 13, color: '#94a3b8' }}>{user.email}</span>
              <button
                type="submit"
                style={{
                  padding: '6px 14px',
                  background: 'transparent',
                  border: '1px solid rgba(255,255,255,0.2)',
                  borderRadius: 7,
                  color: '#cbd5e1',
                  fontSize: 13,
                  cursor: 'pointer',
                }}
              >
                로그아웃
              </button>
            </form>
          </div>
        </div>
      </header>

      {/* ── 메인 콘텐츠 ── */}
      <main className="mb-main" style={{ padding: '28px 28px' }}>

        {/* 수집 섹션 (모바일에서는 숨김 — 확장/스크립트 설치는 PC 전용) */}
        <section className="mb-transaction-content mb-hide-mobile" style={{ marginBottom: 20 }}>
          <SectionTitle>거래내역 수집</SectionTitle>
          <CollectSection />
        </section>

        {/* 설정(카테고리·은행분류·내계좌이체·같이보기)은 헤더 ⚙ 설정 모달로 이동 */}

        {/* 거래내역 */}
        <section className="mb-transaction-content">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 14 }}>
            <SectionTitle>거래내역</SectionTitle>
          </div>

          {/* 조회 조건 */}
          <div style={{ marginBottom: 14 }}>
            <Suspense>
              <FilterBar
                from={from}
                to={to}
                currentBank={bank}
                txCount={txs.length}
                anchorDay={anchorDay}
              />
            </Suspense>
          </div>

          {error && <p style={{ color: '#dc2626', fontSize: 13 }}>불러오기 실패: {error.message}</p>}

          <TransactionList
            txs={txs}
            rules={rules}
            userId={user.id}
            ledgerId={currentLedgerId}
            ownerEmails={ownerEmails}
            bankDefaults={bankDefaults}
            bankToggles={bankToggles}
            autoInternalTransfer={currentLedger?.autoInternalTransfer ?? true}
          />
        </section>
      </main>
    </CategoriesProvider>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 style={{
      margin: '0 0 10px',
      fontSize: 15,
      fontWeight: 700,
      color: '#111827',
      letterSpacing: '-0.01em',
    }}>
      {children}
    </h2>
  );
}

const navLink: React.CSSProperties = {
  padding: '5px 12px',
  borderRadius: 6,
  fontSize: 14,
  color: '#94a3b8',
  textDecoration: 'none',
  fontWeight: 500,
};
const navLinkActive: React.CSSProperties = {
  background: 'rgba(255,255,255,0.1)',
  color: '#f1f5f9',
};
