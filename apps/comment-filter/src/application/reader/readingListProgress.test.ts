import { describe, expect, it } from 'vitest';

import { getReadingListItemProgress } from './readingListProgress';

describe('getReadingListItemProgress', () => {
  it('재생 중인 항목에만 현재 발화 기준 진행률을 표시한다', () => {
    expect(
      getReadingListItemProgress({
        isPlaying: true,
        itemIndex: 1,
        currentIndex: 1,
        currentUtteranceIndex: 3,
        currentUtteranceCount: 6,
      })
    ).toEqual({ isActive: true, progress: 0.5 });
  });

  it('재생하지 않는 항목은 진행 게이지를 표시하지 않는다', () => {
    expect(
      getReadingListItemProgress({
        isPlaying: true,
        itemIndex: 0,
        currentIndex: 1,
        currentUtteranceIndex: 3,
        currentUtteranceCount: 6,
      })
    ).toEqual({ isActive: false, progress: 0 });
  });
});
