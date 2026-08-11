import type { PlateCount } from '../../../../utils/plateCalculator';

export type PlateDiffStatus = 'added' | 'removed' | 'same';

export type PlateDiffEntry = {
  weight: number;
  /** 이번 세트에 한쪽에 끼울 개수. 빼야 하는 원판은 0이 된다. */
  count: number;
  /** 직전 세트 대비 증감. */
  delta: number;
  status: PlateDiffStatus;
};

const toMap = (plates: PlateCount[]): Map<number, number> => {
  const map = new Map<number, number>();
  plates.forEach(({ weight, count }) => {
    map.set(weight, (map.get(weight) ?? 0) + count);
  });
  return map;
};

/**
 * 직전 세트와 이번 세트의 원판 구성을 비교한다.
 *
 * 헬스장에서 실제로 하는 동작은 "몇 장을 더 끼우고 몇 장을 빼느냐"다.
 * 그래서 총 중량이 아니라 원판 단위로 증감을 잡는다.
 * 직전 세트가 없으면(첫 세트) 비교 대상이 없으므로 전부 same으로 둔다.
 */
export const diffPlateCounts = (
  previous: PlateCount[] | null | undefined,
  next: PlateCount[]
): PlateDiffEntry[] => {
  const nextMap = toMap(next);

  if (!previous) {
    return Array.from(nextMap.entries())
      .sort(([a], [b]) => b - a)
      .map(([weight, count]) => ({ weight, count, delta: 0, status: 'same' as const }));
  }

  const previousMap = toMap(previous);
  const weights = Array.from(new Set([...nextMap.keys(), ...previousMap.keys()])).sort((a, b) => b - a);

  return weights.map((weight) => {
    const count = nextMap.get(weight) ?? 0;
    const delta = count - (previousMap.get(weight) ?? 0);
    const status: PlateDiffStatus = delta > 0 ? 'added' : delta < 0 ? 'removed' : 'same';
    return { weight, count, delta, status };
  });
};

/**
 * 원판 한 줄의 표시 문자열.
 *
 * 변화가 없는 원판은 지금 끼울 장수를, 바뀐 원판은 "몇 장을 더 끼우고 빼야 하는지"를
 * 부호와 함께 쓴다. 헬스장에서 실제로 하는 동작이 장수 증감이기 때문이다.
 */
export const formatPlateDiffLabel = (entry: PlateDiffEntry): string => {
  if (entry.status === 'same') {
    return `${entry.weight}kg×${entry.count}`;
  }
  const sign = entry.delta > 0 ? '+' : '-';
  return `${sign}${entry.weight}kg×${Math.abs(entry.delta)}`;
};
