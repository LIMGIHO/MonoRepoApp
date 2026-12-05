import type { RawTransaction } from './transaction';

// 거래내역 중복 감지용 안정 해시. SubtleCrypto 사용 (브라우저/Node 18+).
export async function buildRawHash(parts: {
  bank: string;
  account: string;
  occurredAt: string;
  amount: number;
  direction: string;
  counterparty: string;
}): Promise<string> {
  const data = [
    parts.bank,
    parts.account,
    parts.occurredAt,
    String(parts.amount),
    parts.direction,
    parts.counterparty,
  ].join('|');
  const buf = new TextEncoder().encode(data);
  const hash = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(hash)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}
export function buildCollectedTransactionHash(
  bank: string,
  account: string,
  transaction: Pick<RawTransaction, 'occurredAt' | 'amount' | 'direction' | 'counterparty'>,
): Promise<string> {
  return buildRawHash({
    bank,
    account,
    occurredAt: transaction.occurredAt,
    amount: transaction.amount,
    direction: transaction.direction,
    counterparty: transaction.counterparty ?? '',
  });
}
