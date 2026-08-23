import { describe, expect, it } from 'vitest';

import { getReadingListItemActionLabels } from './readingListItemActions';

describe('getReadingListItemActionLabels', () => {
  it('재생과 원문 이동을 서로 다른 동작으로 안내한다', () => {
    expect(getReadingListItemActionLabels('금리 전망')).toEqual({
      play: '금리 전망 읽기',
      open: '금리 전망 원문 열기',
    });
  });

  it('일시정지된 항목은 낭독 재개로 안내한다', () => {
    expect(getReadingListItemActionLabels('금리 전망', true)).toEqual({
      play: '금리 전망 낭독 재개',
      open: '금리 전망 원문 열기',
    });
  });
});
