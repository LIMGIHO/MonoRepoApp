import { describe, expect, it } from 'vitest';

import { removeCapturedPlaylistItem, sortPlaylistItemsNewestFirst } from './playlistCapture';

describe('sortPlaylistItemsNewestFirst', () => {
  it('발행 시각이 있는 글은 최신 발행일 순으로 정렬한다', () => {
    const items = sortPlaylistItemsNewestFirst([
      { url: 'yesterday', publishedAt: 1_000 },
      { url: 'latest', publishedAt: 3_000 },
      { url: 'today', publishedAt: 2_000 },
    ]);

    expect(items.map((item) => item.url)).toEqual(['latest', 'today', 'yesterday']);
  });

  it('화면 위쪽에 있는 글부터 최근순으로 정렬한다', () => {
    const items = sortPlaylistItemsNewestFirst([
      { url: 'old', visualTop: 640 },
      { url: 'new', visualTop: 120 },
      { url: 'middle', visualTop: 380 },
    ]);

    expect(items.map((item) => item.url)).toEqual(['new', 'middle', 'old']);
  });

  it('화면 위치를 알 수 없는 글은 수집된 순서를 유지한다', () => {
    const items = sortPlaylistItemsNewestFirst([
      { url: 'first' },
      { url: 'second' },
    ]);

    expect(items.map((item) => item.url)).toEqual(['first', 'second']);
  });
});

describe('removeCapturedPlaylistItem', () => {
  it('저장한 글만 선택 목록에서 제거해 다음 글을 이어 담을 수 있다', () => {
    const items = removeCapturedPlaylistItem(
      [{ url: 'first' }, { url: 'second' }, { url: 'third' }],
      'second'
    );

    expect(items.map((item) => item.url)).toEqual(['first', 'third']);
  });
});
