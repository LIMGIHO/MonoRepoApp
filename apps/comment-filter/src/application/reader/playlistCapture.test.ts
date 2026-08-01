import { describe, expect, it } from 'vitest';

import {
  appendPlaylistBatch,
  filterNeighborPlaylistItems,
  markCapturedPlaylistItem,
  mergePlaylistItemsNewestFirst,
  shouldExcludeNonNeighborBlogPlaylist,
  sortPlaylistItemsNewestFirst,
} from './playlistCapture';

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

describe('markCapturedPlaylistItem', () => {
  it('저장한 글의 URL을 중복 없이 표시 목록에 남긴다', () => {
    expect(markCapturedPlaylistItem(['first'], 'second')).toEqual(['first', 'second']);
    expect(markCapturedPlaylistItem(['first'], 'first')).toEqual(['first']);
  });
});

describe('filterNeighborPlaylistItems', () => {
  it('네이버가 이웃 글로 확인한 게시글만 남긴다', () => {
    expect(
      filterNeighborPlaylistItems([
        { url: 'neighbor', isNeighbor: true, isSubscribed: true },
        { url: 'recommended', isNeighbor: false, isSubscribed: false },
        { url: 'recommended-without-cta', isNeighbor: true, isRecommended: true, isSubscribed: false },
        { url: 'neighbor-reacted', isNeighbor: true, isNeighborReaction: true, isSubscribed: false },
        { url: 'unverified', isNeighbor: true },
        { url: 'legacy' },
      ]).map((item) => item.url)
    ).toEqual(['neighbor']);
  });
});

describe('mergePlaylistItemsNewestFirst', () => {
  it('다시 추출한 목록이 적어도 앞서 가져온 글을 유지한다', () => {
    const cached = [
      { url: 'latest', publishedAt: 3_000 },
      { url: 'previous', publishedAt: 2_000 },
      { url: 'older', publishedAt: 1_000 },
    ];
    const refreshed = [
      { url: 'latest', publishedAt: 3_000 },
      { url: 'new', publishedAt: 4_000 },
    ];

    expect(mergePlaylistItemsNewestFirst(cached, refreshed).map((item) => item.url)).toEqual([
      'new',
      'latest',
      'previous',
      'older',
    ]);
  });
});

describe('appendPlaylistBatch', () => {
  it('스크롤로 늦게 불러온 글을 기존 담기 목록에 이어 붙인다', () => {
    const firstBatch = [
      { url: 'first', publishedAt: 3_000 },
      { url: 'second', publishedAt: 2_000 },
    ];
    const nextBatch = [
      { url: 'second', publishedAt: 2_000 },
      { url: 'third', publishedAt: 1_000 },
    ];

    expect(appendPlaylistBatch(firstBatch, nextBatch).map((item) => item.url)).toEqual([
      'first',
      'second',
      'third',
    ]);
  });

  it('이미 표시한 글의 순서는 새 배치가 와도 고정한다', () => {
    const displayed = [
      { url: 'first', publishedAt: 3_000 },
      { url: 'second', publishedAt: 2_000 },
    ];
    const nextBatch = [
      { url: 'newly-found', publishedAt: 4_000 },
      { url: 'third', publishedAt: 1_000 },
    ];

    expect(appendPlaylistBatch(displayed, nextBatch).map((item) => item.url)).toEqual([
      'first',
      'second',
      'newly-found',
      'third',
    ]);
  });
});

describe('shouldExcludeNonNeighborBlogPlaylist', () => {
  it('이웃이 아닌 블로그 홈의 글 목록 전체를 제외한다', () => {
    expect(
      shouldExcludeNonNeighborBlogPlaylist({ isDirectBlogHome: true, isNeighborPage: false })
    ).toBe(true);
    expect(
      shouldExcludeNonNeighborBlogPlaylist({ isDirectBlogHome: false, isNeighborPage: false })
    ).toBe(false);
  });
});
