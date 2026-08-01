import { describe, expect, it } from 'vitest';

import { getReadingListMiniPlayer } from './readingListMiniPlayer';

const first = {
  id: 'first',
  url: 'https://m.blog.naver.com/example/1',
  title: '첫 번째 글',
  author: '작성자',
  content: '본문',
  addedAt: 1,
};
const second = { ...first, id: 'second', url: 'https://m.blog.naver.com/example/2', title: '두 번째 글' };

describe('getReadingListMiniPlayer', () => {
  it('읽기 목록이 비어 있으면 미니 플레이어를 표시하지 않는다', () => {
    expect(getReadingListMiniPlayer({ items: [], currentIndex: -1 })).toBeNull();
  });

  it('현재 재생 글과 전체 순서를 표시한다', () => {
    expect(getReadingListMiniPlayer({ items: [first, second], currentIndex: 1 })).toEqual({
      title: '두 번째 글',
      index: 1,
      total: 2,
    });
  });

  it('아직 재생하지 않은 목록은 첫 글을 표시한다', () => {
    expect(getReadingListMiniPlayer({ items: [first, second], currentIndex: -1 })).toEqual({
      title: '첫 번째 글',
      index: 0,
      total: 2,
    });
  });
});
