'use client';

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { kstDateInput } from '@/lib/period';
import { useCategories } from './categories-context';
import type { TxRow } from './transaction-list';

const timeFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const dayFormat = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', weekday: 'short',
});

export function TransactionTableRows({
  transactions,
  appliedDates,
  sourceLabel,
  categoryOf,
  onChangeCategory,
  savingIds,
  isExcluded,
  renderCells,
}: {
  transactions: TxRow[];
  appliedDates: Record<string, string>;
  sourceLabel: (transaction: TxRow) => string;
  categoryOf: (transaction: TxRow) => string;
  onChangeCategory: (id: string, category: string) => Promise<void>;
  savingIds: ReadonlySet<string>;
  isExcluded?: (transaction: TxRow) => boolean;
  renderCells: (transaction: TxRow) => ReactNode;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editedRows, setEditedRows] = useState<ReadonlyMap<string, TxRow>>(() => new Map());
  const categories = useCategories();
  const days = useMemo(() => {
    // Keep an edited row in place if its new category takes it out of the current filter.
    const visible = new Map(editedRows);
    for (const transaction of transactions) visible.set(transaction.id, transaction);
    const groups = new Map<string, TxRow[]>();
    for (const transaction of visible.values()) {
      const day = appliedDates[transaction.id] || transaction.applied_at || kstDateInput(transaction.occurred_at);
      const rows = groups.get(day);
      if (rows) rows.push(transaction);
      else groups.set(day, [transaction]);
    }
    for (const rows of groups.values()) {
      rows.sort((left, right) =>
        Date.parse(right.occurred_at) - Date.parse(left.occurred_at) || left.id.localeCompare(right.id),
      );
    }
    return [...groups].sort(([left], [right]) => right.localeCompare(left));
  }, [transactions, appliedDates, editedRows]);

  return (
    <tbody>
      {days.map(([day, rows]) => (
        <Fragment key={day}>
          <tr className="mb-day-heading" data-day={day}>
            <th colSpan={6}>{dayFormat.format(new Date(`${day}T00:00:00+09:00`))}</th>
          </tr>
          {rows.map((transaction) => {
            const expanded = expandedId === transaction.id;
            const time = timeFormat.format(new Date(transaction.occurred_at));
            const category = categoryOf(transaction);
            return (
              <tr key={transaction.id} className="mb-transaction-row" data-expanded={expanded}>
                <td className="mb-transaction-overview">
                  <div className="mb-transaction-overview-content">
                    <button
                      type="button"
                      className="mb-transaction-summary"
                      aria-expanded={expanded}
                      onClick={() => setExpandedId(expanded ? null : transaction.id)}
                    >
                      <span className="mb-transaction-name">{transaction.counterparty || '거래'}</span>
                      <span className="mb-transaction-amount" data-direction={transaction.direction} data-excluded={isExcluded?.(transaction)}>
                        {transaction.direction === 'out' ? '−' : '+'}{Number(transaction.amount).toLocaleString('ko-KR')}원
                      </span>
                      <span className="mb-transaction-chevron" aria-hidden="true" />
                    </button>
                    <div className="mb-transaction-meta">
                      <span className="mb-transaction-time">{time}</span>
                      <span className="mb-transaction-source">{sourceLabel(transaction)}</span>
                      <label className="mb-transaction-category-control">
                        <span className="mb-transaction-category-label" aria-hidden="true">
                          {categories.getMeta(category).label}
                        </span>
                        <select
                          className="mb-transaction-category-picker"
                          aria-label={`${transaction.counterparty || '거래'} 카테고리`}
                          value={category}
                          disabled={savingIds.has(transaction.id)}
                          onChange={(event) => {
                            const next = event.currentTarget.value;
                            setEditedRows((rows) => new Map(rows).set(transaction.id, transaction));
                            return onChangeCategory(transaction.id, next);
                          }}
                        >
                          {categories.list.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                        </select>
                      </label>
                    </div>
                  </div>
                </td>
                {renderCells(transaction)}
              </tr>
            );
          })}
        </Fragment>
      ))}
    </tbody>
  );
}
