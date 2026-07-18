// 내 계좌이체 자동 감지 — 같은 금액의 입금(+)/출금(-)이 비슷한 시각에 쌍으로 있으면
// 두 건 모두 내계좌이체로 본다. (예: 우리 출금 -40000 / 신한 입금 +40000 같은 시각)
// 표시 시점 계산용. DB 에 굽지 않는다.

export interface TxLite {
  id: string;
  occurred_at: string;
  amount: string | number;
  direction: 'in' | 'out';
}

const DEFAULT_WINDOW_MS = 2 * 60 * 1000; // 2분 (DB 수집 트리거와 동일)

/** 내계좌이체로 판정된 거래 id 집합. 같은 금액 + 입출금 1쌍 + 시각 차 ≤ window. */
export function detectInternalTransferIds(
  txs: TxLite[],
  windowMs: number = DEFAULT_WINDOW_MS,
): Set<string> {
  const ids = new Set<string>();
  const byAmount = new Map<string, { outs: { id: string; ms: number }[]; ins: { id: string; ms: number }[] }>();

  for (const t of txs) {
    const amt = Number(t.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const key = amt.toString();
    const g = byAmount.get(key) ?? { outs: [], ins: [] };
    const entry = { id: t.id, ms: new Date(t.occurred_at).getTime() };
    if (Number.isNaN(entry.ms)) continue;
    (t.direction === 'out' ? g.outs : g.ins).push(entry);
    byAmount.set(key, g);
  }

  for (const g of byAmount.values()) {
    if (g.outs.length === 0 || g.ins.length === 0) continue;
    g.outs.sort((a, b) => a.ms - b.ms);
    g.ins.sort((a, b) => a.ms - b.ms);
    const usedIn = new Set<number>();
    for (const o of g.outs) {
      let bestIdx = -1;
      let bestDiff = Infinity;
      for (let i = 0; i < g.ins.length; i++) {
        if (usedIn.has(i)) continue;
        const diff = Math.abs(g.ins[i].ms - o.ms);
        if (diff <= windowMs && diff < bestDiff) {
          bestDiff = diff;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        usedIn.add(bestIdx);
        ids.add(o.id);
        ids.add(g.ins[bestIdx].id);
      }
    }
  }
  return ids;
}
