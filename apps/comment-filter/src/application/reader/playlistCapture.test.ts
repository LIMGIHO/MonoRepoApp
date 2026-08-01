import { describe, expect, it } from 'vitest';

import { sortPlaylistItemsNewestFirst } from './playlistCapture';

describe('sortPlaylistItemsNewestFirst', () => {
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
