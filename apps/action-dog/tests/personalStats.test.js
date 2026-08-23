import { describe, expect, it } from 'vitest';

import {
  describePersonalStats,
  EMPTY_PERSONAL_STATS,
  formatRankGap,
  mergeRunIntoStats,
  parsePersonalStats,
  resolveRankGap,
} from '../src/application/personalStats';

describe('parsePersonalStats', () => {
  it('저장된 문자열을 숫자로 읽는다', () => {
    expect(parsePersonalStats({ bestScore: '978000', bestCombo: '18', playCount: '42' })).toEqual({
      bestScore: 978000,
      bestCombo: 18,
      playCount: 42,
    });
  });

  it('값이 없으면 0으로 시작한다', () => {
    expect(parsePersonalStats({})).toEqual(EMPTY_PERSONAL_STATS);
    expect(parsePersonalStats({ bestScore: null, bestCombo: null, playCount: null })).toEqual(
      EMPTY_PERSONAL_STATS,
    );
  });

  it('숫자가 아니거나 음수인 값은 0으로 떨어뜨린다', () => {
    expect(parsePersonalStats({ bestScore: 'abc', bestCombo: '-3', playCount: '1.9' })).toEqual({
      bestScore: 0,
      bestCombo: 0,
      playCount: 1,
    });
  });
});

describe('mergeRunIntoStats', () => {
  const stats = { bestScore: 978000, bestCombo: 18, playCount: 42 };

  it('신기록이면 점수와 콤보를 갱신한다', () => {
    expect(mergeRunIntoStats(stats, { score: 1229000, combo: 21 })).toEqual({
      bestScore: 1229000,
      bestCombo: 21,
      playCount: 43,
    });
  });

  it('기록을 못 넘어도 플레이 횟수는 반드시 늘어난다', () => {
    expect(mergeRunIntoStats(stats, { score: 12000, combo: 3 })).toEqual({
      bestScore: 978000,
      bestCombo: 18,
      playCount: 43,
    });
  });

  it('점수와 콤보는 서로 독립적으로 갱신된다', () => {
    // 점수는 낮았지만 콤보만 신기록인 판.
    expect(mergeRunIntoStats(stats, { score: 5000, combo: 25 })).toEqual({
      bestScore: 978000,
      bestCombo: 25,
      playCount: 43,
    });
  });

  it('첫 판이면 빈 기록에서 시작한다', () => {
    expect(mergeRunIntoStats(EMPTY_PERSONAL_STATS, { score: 3200, combo: 4 })).toEqual({
      bestScore: 3200,
      bestCombo: 4,
      playCount: 1,
    });
  });
});

describe('describePersonalStats', () => {
  it('콤보와 플레이 횟수를 한 줄로 잇는다', () => {
    expect(describePersonalStats({ bestScore: 978000, bestCombo: 18, playCount: 42 })).toBe(
      '최고 콤보 18 · 42판 플레이',
    );
  });

  it('아직 기록이 없는 항목은 아예 빼서 0이 보이지 않게 한다', () => {
    expect(describePersonalStats({ bestScore: 100, bestCombo: 0, playCount: 3 })).toBe('3판 플레이');
    expect(describePersonalStats(EMPTY_PERSONAL_STATS)).toBe('');
  });
});

describe('resolveRankGap', () => {
  it('1위와의 점수 차를 계산한다', () => {
    expect(resolveRankGap(2, 978000, 1229000)).toEqual({ kind: 'behind', rank: 2, gap: 251000 });
  });

  it('내가 1위면 격차 대신 유지 중으로 본다', () => {
    expect(resolveRankGap(1, 1229000, 1229000)).toEqual({ kind: 'leader', rank: 1 });
  });

  it('동점으로 1위를 따라잡았으면 뒤처진 것으로 보지 않는다', () => {
    expect(resolveRankGap(2, 1229000, 1229000)).toEqual({ kind: 'leader', rank: 2 });
  });

  it('내 순위를 모르면(상위 10위 밖) 아무것도 말하지 않는다', () => {
    expect(resolveRankGap(null, null, 1229000)).toEqual({ kind: 'none' });
    expect(resolveRankGap(undefined, 100, 1229000)).toEqual({ kind: 'none' });
  });
});

describe('formatRankGap', () => {
  it('격차를 천 단위로 끊어 보여준다', () => {
    expect(formatRankGap({ kind: 'behind', rank: 2, gap: 251000 })).toBe(
      '내 순위 2위 · 1위까지 251,000점',
    );
  });

  it('1위면 격차 문구를 쓰지 않는다', () => {
    expect(formatRankGap({ kind: 'leader', rank: 1 })).toBe('내 순위 1위 · 시즌 1위를 지키는 중');
  });

  it('표시할 게 없으면 null이라 줄 자체가 사라진다', () => {
    expect(formatRankGap({ kind: 'none' })).toBeNull();
  });
});
