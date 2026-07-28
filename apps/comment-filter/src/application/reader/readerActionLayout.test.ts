import { describe, expect, it } from 'vitest';

import { getReaderActionLayout } from './readerActionLayout';

describe('getReaderActionLayout', () => {
  it('게시글 목록에서는 검색·읽기 목록·필터를 헤더에 표시한다', () => {
    expect(getReaderActionLayout({ pageKind: 'list', canUsePostListActions: true })).toMatchObject({
      showHeaderSearch: true,
      showHeaderReadingList: true,
      showHeaderFilter: true,
      showFloatingReadingList: false,
      showFloatingRead: false,
      showArticleActions: false,
    });
  });

  it('게시글 상세에서는 읽기 목록·필터를 헤더에, 읽기와 담기를 본문에 표시한다', () => {
    expect(getReaderActionLayout({ pageKind: 'post', canUsePostListActions: false })).toMatchObject({
      showHeaderSearch: false,
      showHeaderReadingList: true,
      showHeaderFilter: true,
      showFloatingRead: true,
      showArticleActions: true,
    });
  });
});
