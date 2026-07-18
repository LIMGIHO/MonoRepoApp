import { createSupabaseServer } from '@/lib/supabase/server';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { DashboardClient } from './dashboard-client';
import { CategoriesProvider, type UserCategory } from '../components/categories-context';
import { SettingsModal } from '../components/settings-modal';
import { LedgerCookieSync, LEDGER_COOKIE } from '../components/ledger-cookie-sync';
import type { TxRow, RuleRow } from '../components/transaction-list';
import { kstDateInput, periodRange, recentPeriods } from '@/lib/period';

// cookies() 의존이라 자동으로 동적 렌더된다(force-dynamic 불필요). 과거 force-dynamic은
// 카테고리 stale 방지용이었으나 effManual 해결로 제거 → 이동 시 SSR 왕복이 사라져 빨라짐.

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
  // 정렬: 내 가계부 먼저, 그다음 이름순
  myLedgers.sort((a, b) =>
    a.isOwn === b.isOwn ? a.name.localeCompare(b.name) : a.isOwn ? -1 : 1,
  );

  // 신규 유저 등 가계부가 없으면 기본 가계부 생성 후 반영
  if (myLedgers.length === 0) {
    const { data: newLid } = await supabase.rpc('ensure_default_ledger');
    if (newLid) {
      myLedgers.push({ id: newLid as string, name: '내 가계부', role: 'owner', isOwn: true, autoInternalTransfer: true, anchorDay: 1 });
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
  // 최근 13개 기준일-월(12개월 탭 포함)의 가장 오래된 시작 시점.
  const labels = recentPeriods(13, anchorDay);
  const cutoffIso = periodRange(labels[labels.length - 1], anchorDay).start;

  // ── 거래·규칙·카테고리 (모두 currentLedgerId 의존, 서로 독립 → 병렬 실행) ──
  const [{ data }, { data: ruleData }, { data: ucData }, { data: bankDefData }, { data: bankTogData }] = await Promise.all([
    supabase
      .from('transactions')
      .select(
        'id, user_id, occurred_at, applied_at, amount, direction, counterparty, memo, source, category, user_note, accounts(bank)',
      )
      .eq('ledger_id', currentLedgerId)
      .or(`applied_at.gte.${kstDateInput(cutoffIso)},and(applied_at.is.null,occurred_at.gte.${cutoffIso})`)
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
    supabase
      .from('bank_category_default')
      .select('bank, category_key')
      .eq('ledger_id', currentLedgerId),
    supabase
      .from('bank_month_toggle')
      .select('bank, period_key, enabled')
      .eq('ledger_id', currentLedgerId),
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
          <div className="mb-header-left" style={{ display: 'flex', alignItems: 'center', gap: 24 }}>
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
                <span className="mb-brand-text">가계부</span>
              </span>
            </Link>
            <nav className="mb-nav" style={{ display: 'flex', gap: 2 }}>
              <Link href={`/dashboard?ledger=${currentLedgerId}`} prefetch={false} style={{ ...navLink, ...navLinkActive }}>
                대시보드
              </Link>
              <Link href={`/transactions?ledger=${currentLedgerId}`} prefetch={false} style={navLink}>
                <span className="mb-nav-full">거래내역수집</span><span className="mb-nav-compact">거래내역</span>
              </Link>
            </nav>
          </div>
          <div className="mb-header-actions" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            {myLedgers.length > 1 && (
              <div className="mb-ledger-switcher" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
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
                      {l.name} · {l.anchorDay}일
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
            <SettingsModal
              userId={user.id}
              ledgerId={currentLedgerId}
              canEdit={!!currentLedger?.isOwn}
              bankDefaults={(bankDefData ?? []) as { bank: string; category_key: string }[]}
              autoInternalTransfer={currentLedger?.autoInternalTransfer ?? true}
              rules={(ruleData ?? []) as RuleRow[]}
              anchorDay={anchorDay}
            />
            <form
              className="mb-header-signout"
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
          bankDefaults={(bankDefData ?? []) as { bank: string; category_key: string }[]}
          bankToggles={(bankTogData ?? []) as { bank: string; period_key: string; enabled: boolean }[]}
          autoInternalTransfer={currentLedger?.autoInternalTransfer ?? true}
          anchorDay={anchorDay}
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
