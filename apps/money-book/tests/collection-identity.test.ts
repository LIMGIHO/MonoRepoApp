import { describe, expect, it } from 'vitest';
import { buildCollectedTransactionHash, buildRawHash } from '@packages/money/domain';

describe('수집 거래 식별값', () => {
  const transaction = {
    occurredAt: '2026-11-02T07:07:54.000Z',
    amount: 2800,
    direction: 'out' as const,
    counterparty: '거래처',
  };

  it('수동 분류와 메모를 바꾼 뒤에도 기존 수집 해시와 일치한다', async () => {
    const edited = { ...transaction, category: 'utility', memo: '수정한 메모', appliedDate: '2026-11-03' };
    expect(await buildCollectedTransactionHash('woori', 'main', edited)).toBe(
      await buildRawHash({ ...transaction, bank: 'woori', account: 'main' }),
    );
  });

  it('같은 분의 별도 거래와 다른 계좌의 거래를 같은 해시로 합치지 않는다', async () => {
    const original = await buildCollectedTransactionHash('woori', 'main', transaction);
    expect(await buildCollectedTransactionHash('woori', 'main', {
      ...transaction, occurredAt: '2026-11-02T07:07:23.000Z',
    })).not.toBe(original);
    expect(await buildCollectedTransactionHash('woori', 'other', transaction)).not.toBe(original);
  });
});
