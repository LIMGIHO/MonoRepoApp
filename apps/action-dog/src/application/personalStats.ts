/**
 * 시작 화면의 "내 최고 기록" 카드가 쓰는 개인 기록.
 *
 * 랭킹 보드는 참가자가 늘어야 채워지지만 이 값들은 혼자 플레이해도 항상 채워진다.
 * 시작 화면 하단이 비어 보이던 문제를 참가자 수와 무관하게 해결하는 게 목적이다.
 */
export type PersonalStats = {
  bestScore: number;
  bestCombo: number;
  playCount: number;
};

export const EMPTY_PERSONAL_STATS: PersonalStats = {
  bestScore: 0,
  bestCombo: 0,
  playCount: 0,
};

/** AsyncStorage에서 온 값은 문자열이거나 null이고, 과거 버전이 남긴 쓰레기 값일 수도 있다. */
const toStoredCount = (raw: string | null | undefined): number => {
  const parsed = Number(raw ?? '');
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 0;
};

const toRunCount = (value: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

export const parsePersonalStats = (raw: {
  bestScore?: string | null;
  bestCombo?: string | null;
  playCount?: string | null;
}): PersonalStats => ({
  bestScore: toStoredCount(raw.bestScore),
  bestCombo: toStoredCount(raw.bestCombo),
  playCount: toStoredCount(raw.playCount),
});

/**
 * 한 판이 끝났을 때의 갱신 규칙.
 * 점수·콤보는 최댓값을 유지하고, 플레이 횟수는 기록 경신 여부와 무관하게 항상 1 늘어난다.
 */
export const mergeRunIntoStats = (
  stats: PersonalStats,
  run: { score: number; combo: number },
): PersonalStats => ({
  bestScore: Math.max(stats.bestScore, toRunCount(run.score)),
  bestCombo: Math.max(stats.bestCombo, toRunCount(run.combo)),
  playCount: stats.playCount + 1,
});

/** 최고 점수 아래에 붙는 보조 줄. 아직 기록이 없는 항목은 통째로 빼서 "0"이 노출되지 않게 한다. */
export const describePersonalStats = (stats: PersonalStats): string => {
  const parts: string[] = [];
  if (stats.bestCombo > 0) {
    parts.push(`최고 콤보 ${stats.bestCombo.toLocaleString('ko-KR')}`);
  }
  if (stats.playCount > 0) {
    parts.push(`${stats.playCount.toLocaleString('ko-KR')}판 플레이`);
  }
  return parts.join(' · ');
};

export type RankGap =
  | { kind: 'none' }
  | { kind: 'leader'; rank: number }
  | { kind: 'behind'; rank: number; gap: number };

/**
 * 랭킹 목록을 펼치지 않아도 "내가 몇 위이고 1위까지 얼마 남았는지"를 한 줄로 보여주기 위한 계산.
 *
 * 주의: 현재 랭킹 API는 상위 10위까지만 내려주므로 10위 밖이면 myRank가 null이 되어
 * { kind: 'none' }이 된다. runs 테이블이 들어가기 전까지는 이 한계가 그대로다.
 */
export const resolveRankGap = (
  myRank: number | null | undefined,
  myScore: number | null | undefined,
  topScore: number | null | undefined,
): RankGap => {
  if (myRank == null || myScore == null || myRank <= 0) {
    return { kind: 'none' };
  }
  if (topScore == null || myRank <= 1 || myScore >= topScore) {
    return { kind: 'leader', rank: myRank };
  }
  return { kind: 'behind', rank: myRank, gap: topScore - myScore };
};

export const formatRankGap = (gap: RankGap): string | null => {
  switch (gap.kind) {
    case 'none':
      return null;
    case 'leader':
      return `내 순위 ${gap.rank}위 · 시즌 1위를 지키는 중`;
    case 'behind':
      return `내 순위 ${gap.rank}위 · 1위까지 ${gap.gap.toLocaleString('ko-KR')}점`;
  }
};
