import { createSupabaseServer } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { DashboardClient } from './dashboard-client';
import { ViewToggle } from '../components/view-toggle';
import { CategoriesProvider, type UserCategory } from '../components/categories-context';
import type { TxRow, RuleRow } from '../components/transaction-list';

export default async function DashboardPage(props: {
  searchParams: Promise<{ view?: string }>;
}) {
  const { view = '' } = await props.searchParams;

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // ── 프로필 upsert ──
  await supabase.from('profiles').upsert(
    { id: user.id, email: user.email!, updated_at: new Date().toISOString() },
    { onConflict: 'id' },
  );

  // ── 공유 오너 조회 ──
  const { data: sharedAccessRows } = await supabase
    .from('shared_access')
    .select('owner_id')
    .eq('viewer_id', user.id)
    .eq('status', 'accepted');
  const ownerIds = (sharedAccessRows ?? []).map((r) => r.owner_id as string);

  // 오너 프로필 (ViewToggle용)
  let sharedOwners: { id: string; email: string }[] = [];
  if (ownerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, email')
      .in('id', ownerIds);
    sharedOwners = (profiles ?? []).map((p) => ({
      id: p.id as string,
      email: p.email as string,
    }));
  }

  const viewMode: 'own' | 'shared' =
    view === 'shared' && ownerIds.length > 0 ? 'shared' : 'own';
  const targetUserIds =
    viewMode === 'shared' ? [user.id, ...ownerIds] : [user.id];

  // 최근 13개월 데이터 (12개월 탭까지 지원)
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 12);
  cutoff.setDate(1);
  cutoff.setHours(0, 0, 0, 0);

  const { data } = await supabase
    .from('transactions')
    .select(
      'id, user_id, occurred_at, amount, direction, counterparty, memo, source, category, accounts(bank)',
    )
    .in('user_id', targetUserIds)
    .gte('occurred_at', cutoff.toISOString())
    .order('occurred_at', { ascending: false });

  const { data: ruleData } = await supabase
    .from('category_rules')
    .select('id, pattern, match_field, match_type, category_key, enabled, priority, amount_min, amount_max, exclude_from_total')
    .in('user_id', targetUserIds)
    .order('priority', { ascending: false });

  // ── 사용자 카테고리 (공유보기 시 owner의 카테고리) ──
  const catOwnerId = viewMode === 'shared' && ownerIds.length > 0 ? ownerIds[0] : user.id;
  const { data: ucData } = await supabase
    .from('user_categories')
    .select('key, label, color, excluded, sort_order')
    .eq('user_id', catOwnerId)
    .order('sort_order', { ascending: true });
  const categories = (ucData ?? []) as UserCategory[];

  return (
    <CategoriesProvider list={categories}>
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
              <Link href="/dashboard" style={{ ...navLink, ...navLinkActive }}>
                대시보드
              </Link>
              <Link href="/transactions" style={navLink}>
                거래내역수집
              </Link>
            </nav>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ViewToggle
              viewMode={viewMode}
              sharedOwners={sharedOwners}
              basePath="/dashboard"
              currentParams=""
            />
            <form
              action="/auth/signout"
              method="post"
              style={{ display: 'flex', alignItems: 'center', gap: 12 }}
            >
              <span style={{ fontSize: 13, color: '#94a3b8' }}>{user.email}</span>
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

      <main style={{ padding: '28px 28px' }}>
        <DashboardClient
          txs={(data ?? []) as unknown as TxRow[]}
          rules={(ruleData ?? []) as unknown as RuleRow[]}
          userId={user.id}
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
