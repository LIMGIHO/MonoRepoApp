import { describe, expect, it } from 'vitest';

import { formatGameOverHighlight, resolveGameOverHighlight } from '../src/application/gameOverSummary';

describe('resolveGameOverHighlight', () => {
  it('이전 기록이 없으면 첫 기록으로 본다', () => {
    expect(resolveGameOverHighlight(1200, 0)).toEqual({ kind: 'first_record' });
  });

  it('0점으로 끝나도 이전 기록이 없으면 첫 기록이다', () => {
    expect(resolveGameOverHighlight(0, 0)).toEqual({ kind: 'first_record' });
  });

  it('이전 기록을 넘으면 갱신 폭을 함께 돌려준다', () => {
    expect(resolveGameOverHighlight(15000, 12000)).toEqual({ kind: 'new_record', gain: 3000 });
  });

  it('이전 기록과 같으면 동점으로 본다', () => {
    expect(resolveGameOverHighlight(12000, 12000)).toEqual({ kind: 'tie' });
  });

  it('기록에 못 미치면 남은 점수를 돌려준다', () => {
    expect(resolveGameOverHighlight(10760, 12000)).toEqual({ kind: 'near_miss', remaining: 1240 });
  });

  it('신기록 판정은 이번 판 시작 시점의 기록을 기준으로 한다', () => {
    // useActionDogGame은 game_over 즉시 bestScore를 신기록으로 덮어쓴다.
    // 그 갱신된 값(15000)을 넘기면 동점으로 잘못 판정되므로,
    // 호출부는 반드시 판 시작 시점 값(12000)을 넘겨야 한다.
    expect(resolveGameOverHighlight(15000, 15000)).toEqual({ kind: 'tie' });
    expect(resolveGameOverHighlight(15000, 12000)).toEqual({ kind: 'new_record', gain: 3000 });
  });

  it('손상된 저장값은 비교하지 않고 첫 기록으로 처리한다', () => {
    expect(resolveGameOverHighlight(500, Number.NaN)).toEqual({ kind: 'first_record' });
    expect(resolveGameOverHighlight(500, -10)).toEqual({ kind: 'first_record' });
    expect(resolveGameOverHighlight(Number.NaN, 500)).toEqual({ kind: 'first_record' });
  });
});

describe('formatGameOverHighlight', () => {
  it('남은 점수를 천 단위로 끊어 보여준다', () => {
    expect(formatGameOverHighlight({ kind: 'near_miss', remaining: 1240 })).toBe('최고 기록까지 1,240점');
  });

  it('신기록은 갱신 폭을 보여준다', () => {
    expect(formatGameOverHighlight({ kind: 'new_record', gain: 3000 })).toBe('신기록! 이전 기록 +3,000점');
  });

  it('첫 기록과 동점 문구', () => {
    expect(formatGameOverHighlight({ kind: 'first_record' })).toBe('첫 기록 달성!');
    expect(formatGameOverHighlight({ kind: 'tie' })).toBe('최고 기록과 동점!');
  });
});
