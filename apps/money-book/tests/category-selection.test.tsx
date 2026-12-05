import { afterEach, describe, expect, it, vi } from 'vitest';
import React from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { CATEGORIES, resolveCategory } from '@packages/money/domain';
import { CategoriesProvider } from '../src/app/components/categories-context';
import { TransactionList, type TxRow, type RuleRow } from '../src/app/components/transaction-list';
import { DashboardClient } from '../src/app/dashboard/dashboard-client';

const db = vi.hoisted(() => ({ result: { data: { id: 'tx', category: 'food' }, error: null } as any, refresh: vi.fn(), wait: null as Promise<any> | null }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: db.refresh }) }));
vi.mock('next/link', () => ({ default: ({ children }: any) => children }));
vi.mock('../src/lib/supabase/client', () => ({ createSupabaseBrowser: () => ({ from: () => {
  const query: any = { update: vi.fn(() => query), eq: vi.fn(() => query), select: vi.fn(() => query), single: vi.fn(async () => db.wait ? await db.wait : db.result), then: (resolve: any) => Promise.resolve(db.result).then(resolve) };
  return query;
} }) }));
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const alertMock = vi.fn();
vi.stubGlobal('alert', alertMock);
vi.stubGlobal('window', { setTimeout, clearTimeout });
const custom = '7a267cc6-b5f3-4c38-991a-3998bd33da6c';
const tx: TxRow = { id: 'tx', user_id: 'user', occurred_at: new Date().toISOString(), applied_at: null, amount: 390000, direction: 'out', counterparty: '토뱅임기호', memo: null, source: 'scrape', category: null, accounts: { bank: 'woori' } };
const rule: RuleRow = { id: 'rule', pattern: '토뱅임기호', match_field: 'counterparty', match_type: 'exact', category_key: 'allowance', enabled: true, priority: 0 };
const input = { ...tx, amount: Number(tx.amount) };
const domainRule = { id: 'rule', pattern: rule.pattern, matchField: 'counterparty' as const, matchType: 'exact' as const, categoryKey: 'allowance' as const, enabled: true, priority: 0 };
const categories = [...CATEGORIES.map((c, i) => ({ ...c, excluded: !!c.excluded, sort_order: i })), { key: custom, label: '새 용돈', color: '#123456', excluded: false, sort_order: 100 }];
let renderer: ReactTestRenderer | undefined;
afterEach(async () => { if (renderer) await act(() => renderer!.unmount()); renderer = undefined; db.wait = null; vi.clearAllMocks(); db.result = { data: { id: 'tx', category: 'food' }, error: null }; });
function view(Component: any, txs = [tx], rules = [rule]) {
  return <CategoriesProvider list={categories}><Component txs={txs} rules={rules} userId="user" ledgerId="ledger" /></CategoriesProvider>;
}
const rowSelect = async () => {
  if (!renderer!.root.findAllByType('td').some(n => n.props['data-label'] === '카테고리')) {
    const card = renderer!.root.findAll(n => n.props.point?.txList?.some((t: TxRow) => t.id === 'tx') && typeof n.props.onClick === 'function')[0];
    if (card) await act(() => card.props.onClick());
  }
  const cell = renderer!.root.findAllByType('td').find(n => n.props['data-label'] === '카테고리');
  return cell?.findByType('select');
};

it('적용일과 한국 시간 기준 거래일로 묶어 간단히 표시하고 선택한 거래만 펼친다', async () => {
  await act(() => {
    renderer = create(view(TransactionList, [
      { ...tx, id: 'first', category: 'allowance', occurred_at: '2026-11-02T15:10:00Z', counterparty: '첫 거래' },
      { ...tx, id: 'second', occurred_at: '2026-11-02T15:05:00Z', counterparty: '둘째 거래' },
      { ...tx, id: 'third', occurred_at: '2026-11-02T15:00:00Z', applied_at: '2026-11-01', counterparty: '셋째 거래' },
    ]));
  });
  const groupHeadings = renderer!.root.findAllByProps({ className: 'mb-day-heading' });
  expect(groupHeadings.map(heading => heading.props['data-day'])).toEqual(['2026-11-03', '2026-11-01']);
  const summaries = renderer!.root.findAllByProps({ className: 'mb-transaction-summary' });
  expect(summaries.map(summary => summary.props['aria-expanded'])).toEqual([false, false, false]);
  expect(renderer!.root.findAllByProps({ className: 'mb-transaction-source' })[0].children).toEqual(['우리은행']);
  expect(renderer!.root.findAllByProps({ className: 'mb-transaction-category-label' })[0].children).toEqual(['용돈']);
  expect(renderer!.root.findAllByProps({ className: 'mb-transaction-category-picker' })[0].props.value).toBe('allowance');
  await act(() => summaries[1].props.onClick());
  expect(summaries.map(summary => summary.props['aria-expanded'])).toEqual([false, true, false]);
});

it('접힌 거래 행에서 분류를 바꿔도 현재 필터 목록에서 편집하던 행을 유지한다', async () => {
  await act(() => { renderer = create(view(TransactionList, [{ ...tx, category: 'allowance' }])); });
  const filter = renderer!.root.findByProps({ 'aria-label': '카테고리 필터' });
  await act(() => filter.props.onChange({ target: { value: 'allowance' } }));
  const picker = () => renderer!.root.findByProps({ className: 'mb-transaction-category-picker' });
  expect(renderer!.root.findByProps({ className: 'mb-transaction-summary' }).props['aria-expanded']).toBe(false);
  await act(async () => { await picker().props.onChange({ currentTarget: { value: 'food' } }); });
  expect(picker().props.value).toBe('food');
  await act(() => renderer!.update(view(TransactionList, [{ ...tx, category: 'food' }])));
  expect(picker().props.value).toBe('food');
  await act(() => filter.props.onChange({ target: { value: 'culture' } }));
  expect(renderer!.root.findAllByProps({ className: 'mb-transaction-category-picker' })).toHaveLength(0);
});

it('대시보드에서 거래의 카테고리를 바꿀 때 상세 내역으로 다시 스크롤하지 않는다', async () => {
  const scrollIntoView = vi.fn();
  vi.useFakeTimers();
  try {
    await act(() => {
      renderer = create(view(DashboardClient, [tx, { ...tx, id: 'other' }]), {
        createNodeMock: () => ({ scrollIntoView }),
      });
    });
    const select = await rowSelect();
    await act(() => { vi.runAllTimers(); });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    await act(async () => { await select!.props.onChange({ target: { value: 'food' } }); });
    await act(() => renderer!.update(view(DashboardClient, [{ ...tx, category: 'food' }, { ...tx, id: 'other' }])));
    await act(() => { vi.runAllTimers(); });
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});

describe('수동 분류 우선순위', () => {
  it.each(CATEGORIES.map(c => c.key))('기본 키 %s 선택을 규칙보다 우선한다', key => {
    expect(resolveCategory(input, key, [domainRule])).toBe(key);
  });
  it('추가 카테고리 선택을 기존 규칙보다 우선한다', () => {
    expect(resolveCategory(input, custom, [domainRule])).toBe(custom);
  });
  it('규칙이 없어도 추가 카테고리 선택을 유지한다', () => {
    expect(resolveCategory(input, custom, [])).toBe(custom);
  });
  it('수동 분류를 해제하면 규칙을 적용한다', () => {
    expect(resolveCategory(input, null, [domainRule])).toBe('allowance');
  });
});

describe.each([['거래 목록', TransactionList], ['대시보드', DashboardClient]])('%s', (_, Component) => {
  it('설정에서 수정한 규칙을 서버 갱신 후 반영한다', async () => {
    await act(() => { renderer = create(view(Component)); });
    await act(() => renderer!.update(view(Component, [tx], [{ ...rule, category_key: 'food' }])));
    expect((await rowSelect())?.props.value).toBe('food');
  });
  it('서버에서 변경된 기존 거래의 분류를 반영한다', async () => {
    await act(() => { renderer = create(view(Component, [{ ...tx, category: 'allowance' }])); });
    await act(() => renderer!.update(view(Component, [{ ...tx, category: 'food' }])));
    expect((await rowSelect())?.props.value).toBe('food');
  });
  it('추가 카테고리를 선택하면 즉시 적용하고 새로고침 후에도 유지한다', async () => {
    db.result = { data: { id: 'tx', category: custom }, error: null };
    await act(() => { renderer = create(view(Component)); });
    const select = await rowSelect();
    await act(async () => { await select!.props.onChange({ target: { value: custom } }); });
    expect((await rowSelect())?.props.value).toBe(custom);
    await act(() => renderer!.update(view(Component, [{ ...tx, category: custom }])));
    expect((await rowSelect())?.props.value).toBe(custom);
  });
  it('저장된 행이 없으면 성공으로 처리하지 않고 선택을 되돌린다', async () => {
    db.result = { data: null, error: null };
    await act(() => { renderer = create(view(Component)); });
    const select = await rowSelect();
    await act(async () => { await select!.props.onChange({ target: { value: 'food' } }); });
    expect(alertMock).toHaveBeenCalled();
    expect((await rowSelect())?.props.value).toBe('allowance');
  });
  it('서버 오류가 나면 기존 선택을 복원한다', async () => {
    db.result = { data: null, error: { message: '저장 권한 없음' } };
    await act(() => { renderer = create(view(Component)); });
    const select = await rowSelect();
    await act(async () => { await select!.props.onChange({ target: { value: 'food' } }); });
    expect((await rowSelect())?.props.value).toBe('allowance');
    expect(alertMock).toHaveBeenCalledWith(expect.stringContaining('저장 권한 없음'));
    expect(db.refresh).not.toHaveBeenCalled();
  });
  it('저장 중 이전 서버 값이 도착해도 선택을 유지하고 중복 변경을 막는다', async () => {
    let finish!: (value: any) => void;
    db.wait = new Promise(resolve => { finish = resolve; });
    await act(() => { renderer = create(view(Component)); });
    const select = await rowSelect();
    await act(() => { void select!.props.onChange({ target: { value: 'food' } }); });
    await act(() => renderer!.update(view(Component, [{ ...tx }])));
    expect((await rowSelect())?.props.value).toBe('food');
    expect((await rowSelect())?.props.disabled).toBe(true);
    const currentSelect = await rowSelect();
    await act(() => { void currentSelect!.props.onChange({ target: { value: custom } }); });
    expect((await rowSelect())?.props.value).toBe('food');
    await act(async () => { finish({ data: { id: 'tx', category: 'food' }, error: null }); await db.wait; });
    expect((await rowSelect())?.props.disabled).toBe(false);
  });
  it('금액 조건에 맞지 않는 규칙을 적용하지 않는다', async () => {
    await act(() => { renderer = create(view(Component, [{ ...tx, category: 'food' }], [{ ...rule, amount_min: 500000 }])); });
    await act(() => renderer!.update(view(Component, [tx], [{ ...rule, amount_min: 500000 }])));
    expect((await rowSelect())?.props.value ?? 'etc').toBe('etc');
  });
});

it('수동 분류 해제 중에도 이전 서버 값으로 되돌리지 않는다', async () => {
  let finish!: (value: any) => void;
  db.wait = new Promise(resolve => { finish = resolve; });
  await act(() => { renderer = create(view(TransactionList, [{ ...tx, category: 'food' }])); });
  const clear = renderer!.root.findByProps({ title: '수동 분류 해제' });
  await act(() => { void clear.props.onClick(); });
  await act(() => renderer!.update(view(TransactionList, [{ ...tx, category: 'food' }])));
  expect((await rowSelect())?.props.value).toBe('allowance');
  await act(async () => { finish({ data: { id: 'tx', category: null }, error: null }); await db.wait; });
});
