import { describe, expect, it } from 'vitest';

import { getReaderActionLayout } from './readerActionLayout';

describe('getReaderActionLayout', () => {
  it('게시글 목록에서는 검색·글 담기·필터를 헤더에 표시한다', () => {
    expect(getReaderActionLayout({ pageKind: 'list', canUsePostListActions: true })).toMatchObject({
      showHeaderSearch: true,
      showHeaderReadingList: false,
      showHeaderPlaylistCapture: true,
      showHeaderFilter: true,
      showReadingListCapture: true,
      showFloatingReadingList: false,
      showFloatingRead: false,
    });
  });

  it('게시글 상세에서는 필터를 헤더에, 읽기를 플로팅 버튼으로 표시한다', () => {
    expect(getReaderActionLayout({ pageKind: 'post', canUsePostListActions: false })).toMatchObject({
      showHeaderSearch: false,
      showHeaderReadingList: false,
      showHeaderPlaylistCapture: false,
      showHeaderFilter: true,
      showReadingListCapture: false,
      showFloatingRead: true,
    });
  });
});
