import { describe, expect, it } from 'vitest';

import { addReadingItem, createReadingListState } from '../../domain/reader/readingList';
import { prepareReadingListPlayback } from './readingListPlayback';

const item = {
  id: 'post-1',
  url: 'https://m.blog.naver.com/sample/1',
  title: '읽을 글',
  author: '작성자',
  content: '저장할 본문',
  addedAt: 1,
};

describe('prepareReadingListPlayback', () => {
  it('새 글을 저장하고 새 항목의 인덱스를 반환한다', () => {
    const result = prepareReadingListPlayback(createReadingListState(), item);

    expect(result).toMatchObject({ index: 0, added: true });
    expect(result.state.items).toEqual([item]);
  });

  it('같은 URL은 기존 항목을 반환하고 본문을 바꾸지 않는다', () => {
    const state = addReadingItem(createReadingListState(), item);
    const result = prepareReadingListPlayback(state, { ...item, content: '새 본문' });

    expect(result).toMatchObject({ index: 0, added: false });
    expect(result.state.items[0].content).toBe(item.content);
  });
});
