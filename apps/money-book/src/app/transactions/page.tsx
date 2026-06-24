import { createSupabaseServer } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import Link from 'next/link';
import { CollectSection } from '../components/collect-section';
import { FilterBar } from '../components/filter-bar';
import { SharedAccessSection } from '../components/shared-access-section';
import { CategoriesProvider, type UserCategory } from '../components/categories-context';
import { CategoriesManager } from '../components/categories-manager';
import { LedgerCookieSync, LEDGER_COOKIE } from '../components/ledger-cookie-sync';
import {
  TransactionList,
  type TxRow,
  type RuleRow,
} from '../components/transaction-list';

// 쿠키 의존 + 항상 최신 DB 상태를 반영해야 하므로 매 요청 서버 렌더 강제.
// client Router Cache가 옛 RSC payload(카테고리 stale)를 재사용하는 문제를 원천 차단.
export const dynamic = 'force-dynamic';

export default async function Home(props: {
  searchParams: Promise<{ month?: string; bank?: string; ledger?: string }>;
}) {
  const { month = '', bank = '', ledger = '' } = await props.searchParams;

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
      .select('ledger_id, role, ledgers(id, name, created_by)')
      .eq('user_id', user.id),
  ]);

  type LedgerInfo = { id: string; name: string; role: string; isOwn: boolean };
  const myLedgers: LedgerInfo[] = (memberRows ?? []).map((r) => {
    const l = (Array.isArray(r.ledgers) ? r.ledgers[0] : r.ledgers) as
      | { id: string; name: string; created_by: string }
      | null;
    return {
      id: r.ledger_id as string,
      name: l?.name ?? '가계부',
      role: r.role as string,
      isOwn: l?.created_by === user.id,
    };
  });
  myLedgers.sort((a, b) =>
    a.isOwn === b.isOwn ? a.name.localeCompare(b.name) : a.isOwn ? -1 : 1,
  );
  if (myLedgers.length === 0) {
    const { data: newLid } = await supabase.rpc('ensure_default_ledger');
    if (newLid) {
      myLedgers.push({ id: newLid as string, name: '내 가계부', role: 'owner', isOwn: true });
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
  // 쿠키는 "데이터 있는 가계부"일 때만 존중(빈 가계부로 고정되는 문제 방지)
  const savedValid =
    savedLedger &&
    myLedgers.some((l) => l.id === savedLedger) &&
    (myLedgers.length <= 1 || (ledgerCounts.get(savedLedger) ?? 0) > 0);
  const currentLedger =
    (ledger && myLedgers.find((l) => l.id === ledger)) ||
    (savedValid && myLedgers.find((l) => l.id === savedLedger)) ||
    defaultLedger;
  const currentLedgerId = currentLedger?.id ?? '';

  // ── 멤버 이메일 · 은행 계좌 · 규칙 · 카테고리 (모두 거래 조회와 독립 → 병렬 실행) ──
  const [
    { data: memberUsers },
    accsRes,
    { data: ruleData },
    { data: catData },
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
  ]);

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

  // ── 거래 조회 (전체) ──
  // Supabase 는 요청당 기본 1000건 상한이 있어, range 로 페이지네이션해 모두 가져온다.
  const monthRange = month
    ? (() => {
        const [y, m] = month.split('-').map(Number);
        return {
          start: new Date(y, m - 1, 1).toISOString(),
          end: new Date(y, m, 1).toISOString(),
        };
      })()
    : null;

  const PAGE = 1000;
  const txs: TxRow[] = [];
  let error: { message: string } | null = null;
  for (let from = 0; ; from += PAGE) {
    let q = supabase
      .from('transactions')
      .select('id, user_id, occurred_at, amount, direction, counterparty, memo, source, category, user_note, accounts(bank)')
      .eq('ledger_id', currentLedgerId)
      .order('occurred_at', { ascending: false })
      .range(from, from + PAGE - 1);
    if (monthRange) q = q.gte('occurred_at', monthRange.start).lt('occurred_at', monthRange.end);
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
              <span style={{ fontSize: 22 }}>💰</span>
              <span style={{
                fontSize: 18,
                fontWeight: 700,
                color: '#f8fafc',
                letterSpacing: '-0.02em',
              }}>
                가계부
              </span>
            </Link>
            <nav style={{ display: 'flex', gap: 2 }}>
              <Link href="/dashboard" prefetch={false} style={navLink}>대시보드</Link>
              <Link href="/transactions" prefetch={false} style={{ ...navLink, ...navLinkActive }}>거래내역수집</Link>
            </nav>
          </div>

          {/* 가계부 선택 + 사용자 + 로그아웃 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {myLedgers.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {myLedgers.map((l) => {
                  const active = l.id === currentLedgerId;
                  const qs = new URLSearchParams({ ledger: l.id });
                  if (month) qs.set('month', month);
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
                      {l.name}
                      {!l.isOwn && (
                        <span style={{ marginLeft: 5, fontSize: 11, opacity: 0.7 }}>공유</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
            <form action="/auth/signout" method="post" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
        <section className="mb-hide-mobile" style={{ marginBottom: 20 }}>
          <SectionTitle>거래내역 수집</SectionTitle>
          <CollectSection />
        </section>

        {/* 같이 보기 관리 */}
        <section style={{ marginBottom: 20 }}>
          <SectionTitle>같이 보기 관리</SectionTitle>
          <SharedAccessSection myUserId={user.id} />
        </section>

        {/* 카테고리 관리 */}
        <section style={{ marginBottom: 20 }}>
          <SectionTitle>카테고리 관리</SectionTitle>
          <CategoriesManager userId={user.id} ledgerId={currentLedgerId} />
        </section>

        {/* 거래내역 */}
        <section>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 14 }}>
            <SectionTitle>거래내역</SectionTitle>
          </div>

          {/* 조회 조건 */}
          <div style={{ marginBottom: 14 }}>
            <Suspense>
              <FilterBar
                currentMonth={month}
                currentBank={bank}
                txCount={txs.length}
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
