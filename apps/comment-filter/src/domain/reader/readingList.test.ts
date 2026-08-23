import { describe, expect, it } from 'vitest';

import {
  addReadingItem,
  clearReadingList,
  createReadingListState,
  moveReadingItem,
  normalizeReadingListState,
  removeReadingItem,
} from './readingList';

const first = {
  id: 'a',
  url: 'https://m.blog.naver.com/a/1',
  title: '첫 글',
  author: '가',
  content: '본문 하나',
  addedAt: 1,
};
const second = {
  id: 'b',
  url: 'https://m.blog.naver.com/a/2',
  title: '둘째 글',
  author: '나',
  content: '본문 둘',
  addedAt: 2,
};

describe('readingList', () => {
  it('동일 URL은 한 번만 저장한다', () => {
    const once = addReadingItem(createReadingListState(), first);

    expect(addReadingItem(once, { ...first, id: 'new-id' })).toEqual(once);
  });

  it('현재 재생 항목을 위로 이동하면 현재 인덱스도 이동한다', () => {
    expect(moveReadingItem({ items: [first, second], currentIndex: 1 }, 1, 'up')).toEqual({
      items: [second, first],
      currentIndex: 0,
    });
  });

  it('현재 항목을 삭제하면 같은 위치의 다음 항목을 가리킨다', () => {
    expect(removeReadingItem({ items: [first, second], currentIndex: 0 }, first.id)).toEqual({
      items: [second],
      currentIndex: 0,
    });
  });

  it('전체 삭제하면 재생 위치도 초기화한다', () => {
    expect(clearReadingList({ items: [first, second], currentIndex: 1 })).toEqual({
      items: [],
      currentIndex: -1,
    });
  });

  it('작성자가 비어 있는 저장 글도 복원한다', () => {
    expect(normalizeReadingListState({
      items: [{ ...first, author: '' }],
      currentIndex: 0,
    })).toMatchObject({
      items: [{ id: first.id, author: '' }],
      currentIndex: 0,
    });
  });
});
