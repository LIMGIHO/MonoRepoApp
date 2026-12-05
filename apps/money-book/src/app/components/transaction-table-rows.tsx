'use client';

import { Fragment, useMemo, useState, type ReactNode } from 'react';
import { kstDateInput } from '@/lib/period';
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
  describe,
  isExcluded,
  renderCells,
}: {
  transactions: TxRow[];
  appliedDates: Record<string, string>;
  describe: (transaction: TxRow) => { source: string; category: string };
  isExcluded?: (transaction: TxRow) => boolean;
  renderCells: (transaction: TxRow) => ReactNode;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const days = useMemo(() => {
    const groups = new Map<string, TxRow[]>();
    for (const transaction of transactions) {
      const day = appliedDates[transaction.id] || transaction.applied_at || kstDateInput(transaction.occurred_at);
      const rows = groups.get(day);
      if (rows) rows.push(transaction);
      else groups.set(day, [transaction]);
    }
    return [...groups].sort(([left], [right]) => right.localeCompare(left));
  }, [transactions, appliedDates]);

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
            const { source, category } = describe(transaction);
            return (
              <tr key={transaction.id} className="mb-transaction-row" data-expanded={expanded}>
                <td className="mb-transaction-overview">
                  <button
                    type="button"
                    className="mb-transaction-summary"
                    aria-expanded={expanded}
                    onClick={() => setExpandedId(expanded ? null : transaction.id)}
                  >
                    <span className="mb-transaction-time">{time}</span>
                    <span className="mb-transaction-description">
                      <span className="mb-transaction-name">{transaction.counterparty || '거래'}</span>
                      <span className="mb-transaction-meta">
                        <span className="mb-transaction-source">{source}</span>
                        <span aria-hidden="true">·</span>
                        <span className="mb-transaction-category">{category}</span>
                      </span>
                    </span>
                    <span className="mb-transaction-amount" data-direction={transaction.direction} data-excluded={isExcluded?.(transaction)}>
                      {transaction.direction === 'out' ? '−' : '+'}{Number(transaction.amount).toLocaleString('ko-KR')}원
                    </span>
                    <span className="mb-transaction-chevron" aria-hidden="true" />
                  </button>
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
