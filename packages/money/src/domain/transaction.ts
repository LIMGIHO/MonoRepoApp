export type TxDirection = 'in' | 'out';
export type TxSource = 'scrape' | 'upload' | 'manual';

export interface RawTransaction {
  occurredAt: string;
  occurredAtHasSeconds?: boolean;
  amount: number;
  direction: TxDirection;
  counterparty: string | null;
  memo: string | null;
  balanceAfter: number | null;
  branch: string | null;
  rawText: string;
}

export interface Transaction {
  id: string;
  userId: string;
  accountId: string | null;
  occurredAt: string;
  amount: number;
  direction: TxDirection;
  counterparty: string | null;
  memo: string | null;
  balanceAfter: number | null;
  branch: string | null;
  categoryId: string | null;
  source: TxSource;
  rawHash: string;
  createdAt: string;
}
