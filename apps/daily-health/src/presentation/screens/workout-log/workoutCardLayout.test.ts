import { describe, expect, it } from 'vitest';

import { getWorkoutCardMargins, getWorkoutContentPadding } from './workoutCardLayout';

describe('getWorkoutCardMargins', () => {
  it('일반 모드에서 전체 콘텐츠 패딩과 맞춰 카드 마진을 없앤다', () => {
    expect(getWorkoutCardMargins({ oneHandEnabled: false, primaryHand: 'right' })).toEqual({
      marginLeft: 0,
      marginRight: 0,
    });
  });

  it('왼손 모드에서도 카드 마진을 없애 전체 콘텐츠 폭을 사용한다', () => {
    expect(getWorkoutCardMargins({ oneHandEnabled: true, primaryHand: 'left' })).toEqual({
      marginLeft: 0,
      marginRight: 0,
    });
  });

  it('오른손 모드에서도 카드 마진을 없애 전체 콘텐츠 폭을 사용한다', () => {
    expect(getWorkoutCardMargins({ oneHandEnabled: true, primaryHand: 'right' })).toEqual({
      marginLeft: 0,
      marginRight: 0,
    });
  });
});

describe('getWorkoutContentPadding', () => {
  it('모든 손 모드에서 상단 데이터도 좌우 8dp 여백을 사용한다', () => {
    expect(getWorkoutContentPadding()).toEqual({ paddingLeft: 8, paddingRight: 8 });
  });
});
