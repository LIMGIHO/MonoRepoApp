import { createSupabaseServer } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import Link from 'next/link';
import { CollectSection } from '../components/collect-section';
import { FilterBar } from '../components/filter-bar';
import { SharedAccessSection } from '../components/shared-access-section';
import { ViewToggle } from '../components/view-toggle';
import { CategoriesProvider, type UserCategory } from '../components/categories-context';
import { CategoriesManager } from '../components/categories-manager';
import {
  TransactionList,
  type TxRow,
  type RuleRow,
} from '../components/transaction-list';

export default async function Home(props: {
  searchParams: Promise<{ month?: string; bank?: string; view?: string }>;
}) {
  const { month = '', bank = '', view = '' } = await props.searchParams;

  const supabase = await createSupabaseServer();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  // ── 프로필 upsert (이메일 조회에 필요) ──
  await supabase.from('profiles').upsert(
    { id: user.id, email: user.email!, updated_at: new Date().toISOString() },
    { onConflict: 'id' },
  );

  // ── 공유 계정 조회 (나에게 데이터를 공유한 오너 목록) ──
  const { data: sharedAccessRows } = await supabase
    .from('shared_access')
    .select('owner_id')
    .eq('viewer_id', user.id)
    .eq('status', 'accepted');
  const ownerIds = (sharedAccessRows ?? []).map((r) => r.owner_id as string);

  let ownerEmails: Record<string, string> = {};
  let sharedOwners: { id: string; email: string }[] = [];
  if (ownerIds.length > 0) {
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, email')
      .in('id', ownerIds);
    ownerEmails = Object.fromEntries(
      (profiles ?? []).map((p) => [p.id as string, p.email as string]),
    );
    sharedOwners = (profiles ?? []).map((p) => ({
      id: p.id as string,
      email: p.email as string,
    }));
  }

  // ── 뷰 모드 결정 ──
  const viewMode: 'own' | 'shared' =
    view === 'shared' && ownerIds.length > 0 ? 'shared' : 'own';
  const targetUserIds =
    viewMode === 'shared' ? [user.id, ...ownerIds] : [user.id];

  // ── 은행 필터: account_id 목록으로 변환 ──
  let accountIds: string[] | null = null;
  if (bank) {
    const { data: accs } = await supabase
      .from('accounts')
      .select('id')
      .in('user_id', targetUserIds)
      .eq('bank', bank);
    accountIds = (accs ?? []).map((a: { id: string }) => a.id);
  }

  // ── 거래 조회 ──
  let query = supabase
    .from('transactions')
    .select('id, user_id, occurred_at, amount, direction, counterparty, memo, source, category, accounts(bank)')
    .in('user_id', targetUserIds)
    .order('occurred_at', { ascending: false })
    .limit(500);

  if (month) {
    const [y, m] = month.split('-').map(Number);
    const start = new Date(y, m - 1, 1).toISOString();
    const end   = new Date(y, m,     1).toISOString();
    query = query.gte('occurred_at', start).lt('occurred_at', end);
  }

  if (accountIds !== null) {
    query = accountIds.length === 0
      ? query.in('account_id', ['00000000-0000-0000-0000-000000000000'])
      : query.in('account_id', accountIds);
  }

  const { data, error } = await query;
  const txs = (data ?? []) as unknown as TxRow[];

  // ── 분류 규칙 조회 (내 것 + 공유 오너 것 합산) ──
  const { data: ruleData } = await supabase
    .from('category_rules')
    .select('id, pattern, match_field, match_type, category_key, enabled, priority, amount_min, amount_max, exclude_from_total')
    .in('user_id', targetUserIds)
    .order('priority', { ascending: false });
  const rules = (ruleData ?? []) as unknown as RuleRow[];

  // ── 사용자 카테고리 조회 (공유보기 시 owner의 카테고리 사용) ──
  const catOwnerId = viewMode === 'shared' && ownerIds.length > 0 ? ownerIds[0] : user.id;
  const { data: catData } = await supabase
    .from('user_categories')
    .select('key, label, color, excluded, sort_order')
    .eq('user_id', catOwnerId)
    .order('sort_order', { ascending: true });
  const categories = (catData ?? []) as UserCategory[];

  return (
    <CategoriesProvider list={categories}>
      {/* ── 상단 네비게이션 ── */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        background: '#0f172a',
        borderBottom: '1px solid rgba(255,255,255,0.06)',
      }}>
        <div style={{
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
              <Link href="/dashboard" style={navLink}>대시보드</Link>
              <Link href="/transactions" style={{ ...navLink, ...navLinkActive }}>거래내역수집</Link>
            </nav>
          </div>

          {/* 뷰 토글 + 사용자 + 로그아웃 */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <ViewToggle
              viewMode={viewMode}
              sharedOwners={sharedOwners}
              basePath="/transactions"
              currentParams={new URLSearchParams({ month, bank }).toString()}
            />
            <form action="/auth/signout" method="post" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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

      {/* ── 메인 콘텐츠 ── */}
      <main style={{ padding: '28px 28px' }}>

        {/* 수집 섹션 */}
        <section style={{ marginBottom: 20 }}>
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
          <CategoriesManager userId={user.id} />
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
