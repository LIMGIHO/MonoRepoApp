import { describe, expect, it } from 'vitest';

import { addReadingItem, createReadingListState } from '../../domain/reader/readingList';
import {
  prepareReadingListPlayback,
  resolveReadingListTitle,
  syncPlaybackPosition,
} from './readingListPlayback';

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

  it('같은 URL의 기본 제목은 추출한 실제 제목으로 보정한다', () => {
    const untitled = { ...item, title: '제목 없는 글' };
    const state = addReadingItem(createReadingListState(), untitled);
    const result = prepareReadingListPlayback(state, { ...item, title: '실제 게시글 제목' });

    expect(result).toMatchObject({ index: 0, added: false });
    expect(result.state.items[0]).toMatchObject({
      title: '실제 게시글 제목',
      content: untitled.content,
    });
  });

  it('같은 URL의 블로그 기본 제목은 실제 제목으로 보정한다', () => {
    const genericTitle = { ...item, title: '블로그' };
    const state = addReadingItem(createReadingListState(), genericTitle);
    const result = prepareReadingListPlayback(state, { ...item, title: '실제 게시글 제목' });

    expect(result.state.items[0].title).toBe('실제 게시글 제목');
  });
});

describe('syncPlaybackPosition', () => {
  const second = { ...item, id: 'post-2', url: 'https://m.blog.naver.com/sample/2', title: '둘째 글' };

  it('재생 중인 글의 id로 현재 위치를 맞춘다', () => {
    const state = { items: [second, item], currentIndex: 1 };

    expect(syncPlaybackPosition(state, { currentId: 'post-2' })).toEqual({
      items: [second, item],
      currentIndex: 0,
    });
  });

  it('순서를 바꿔도 재생 중인 글을 계속 가리킨다', () => {
    const reordered = { items: [second, item], currentIndex: 1 };

    expect(syncPlaybackPosition(reordered, { currentId: 'post-1' }).currentIndex).toBe(1);
  });

  it('목록에 없는 id는 현재 위치를 비운다', () => {
    const state = { items: [item], currentIndex: 0 };

    expect(syncPlaybackPosition(state, { currentId: 'post-9' }).currentIndex).toBe(-1);
  });

  it('id가 없는 이벤트는 현재 위치를 건드리지 않는다', () => {
    const state = { items: [item, second], currentIndex: 1 };

    expect(syncPlaybackPosition(state, { currentId: '' })).toBe(state);
    expect(syncPlaybackPosition(state, {})).toBe(state);
  });
});

describe('resolveReadingListTitle', () => {
  it('헤더의 게시글 제목을 본문 추출 제목보다 우선한다', () => {
    expect(
      resolveReadingListTitle({
        extractedTitle: '실제 게시글 제목',
        headerTitle: '헤더의 실제 게시글 제목',
      })
    ).toBe('헤더의 실제 게시글 제목');
  });

  it('추출 제목이 없으면 헤더 제목과 기본값을 차례로 사용한다', () => {
    expect(resolveReadingListTitle({ headerTitle: '헤더 제목' })).toBe('헤더 제목');
    expect(resolveReadingListTitle({})).toBe('제목 없는 글');
  });
});
