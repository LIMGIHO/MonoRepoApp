import { createSupabaseServer } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { DashboardClient } from './dashboard-client';
import { CategoriesProvider, type UserCategory } from '../components/categories-context';
import { LedgerCookieSync, LEDGER_COOKIE } from '../components/ledger-cookie-sync';
import type { TxRow, RuleRow } from '../components/transaction-list';

// 쿠키 의존 + 항상 최신 DB 상태를 반영해야 하므로 매 요청 서버 렌더 강제.
// client Router Cache가 옛 RSC payload(카테고리 stale)를 재사용하는 문제를 원천 차단.
export const dynamic = 'force-dynamic';

export default async function DashboardPage(props: {
  searchParams: Promise<{ ledger?: string }>;
}) {
  const { ledger = '' } = await props.searchParams;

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
  // 정렬: 내 가계부 먼저, 그다음 이름순
  myLedgers.sort((a, b) =>
    a.isOwn === b.isOwn ? a.name.localeCompare(b.name) : a.isOwn ? -1 : 1,
  );

  // 신규 유저 등 가계부가 없으면 기본 가계부 생성 후 반영
  if (myLedgers.length === 0) {
    const { data: newLid } = await supabase.rpc('ensure_default_ledger');
    if (newLid) {
      myLedgers.push({ id: newLid as string, name: '내 가계부', role: 'owner', isOwn: true });
    }
  }

  // 현재 선택 가계부: URL 파라미터 > 저장된 쿠키 > 내 가계부(또는 첫 번째)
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

  // 최근 13개월 데이터 (12개월 탭까지 지원)
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 12);
  cutoff.setDate(1);
  cutoff.setHours(0, 0, 0, 0);

  // ── 거래·규칙·카테고리 (모두 currentLedgerId 의존, 서로 독립 → 병렬 실행) ──
  const [{ data }, { data: ruleData }, { data: ucData }] = await Promise.all([
    supabase
      .from('transactions')
      .select(
        'id, user_id, occurred_at, amount, direction, counterparty, memo, source, category, user_note, accounts(bank)',
      )
      .eq('ledger_id', currentLedgerId)
      .gte('occurred_at', cutoff.toISOString())
      .order('occurred_at', { ascending: false }),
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
  const categories = (ucData ?? []) as UserCategory[];

  return (
    <CategoriesProvider list={categories}>
      <LedgerCookieSync ledgerId={currentLedgerId} />
      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          background: '#0f172a',
          borderBottom: '1px solid rgba(255,255,255,0.06)',
        }}
      >
        <div
          className="mb-header-inner"
          style={{
            padding: '0 28px',
            height: 56,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
            <Link
              href="/"
              style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}
            >
              <span style={{ fontSize: 22 }}>💰</span>
              <span
                style={{
                  fontSize: 18,
                  fontWeight: 700,
                  color: '#f8fafc',
                  letterSpacing: '-0.02em',
                }}
              >
                가계부
              </span>
            </Link>
            <nav style={{ display: 'flex', gap: 2 }}>
              <Link href="/dashboard" prefetch={false} style={{ ...navLink, ...navLinkActive }}>
                대시보드
              </Link>
              <Link href="/transactions" prefetch={false} style={navLink}>
                거래내역수집
              </Link>
            </nav>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {myLedgers.length > 1 && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {myLedgers.map((l) => {
                  const active = l.id === currentLedgerId;
                  return (
                    <Link
                      key={l.id}
                      href={`/dashboard?ledger=${l.id}`}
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
                        <span style={{ marginLeft: 5, fontSize: 11, opacity: 0.7 }}>
                          공유
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            )}
            <form
              action="/auth/signout"
              method="post"
              style={{ display: 'flex', alignItems: 'center', gap: 12 }}
            >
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

      <main className="mb-main" style={{ padding: '28px 28px' }}>
        <DashboardClient
          txs={(data ?? []) as unknown as TxRow[]}
          rules={(ruleData ?? []) as unknown as RuleRow[]}
          userId={user.id}
          ledgerId={currentLedgerId}
        />
      </main>
    </CategoriesProvider>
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
