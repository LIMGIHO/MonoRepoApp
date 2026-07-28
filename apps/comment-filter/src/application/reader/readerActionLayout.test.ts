import { describe, expect, it } from 'vitest';

import { getReaderActionLayout } from './readerActionLayout';

describe('getReaderActionLayout', () => {
  it('게시글 목록에서는 검색과 읽기 목록 플로팅 버튼만 표시한다', () => {
    expect(getReaderActionLayout({ pageKind: 'list', canUsePostListActions: true })).toMatchObject({
      showHeaderSearch: true,
      showFloatingReadingList: true,
      showFloatingRead: false,
      showArticleActions: false,
    });
  });

  it('게시글 상세에서는 읽기 플로팅 버튼과 상세 행동만 표시한다', () => {
    expect(getReaderActionLayout({ pageKind: 'post', canUsePostListActions: false })).toMatchObject({
      showHeaderSearch: false,
      showFloatingReadingList: false,
      showFloatingRead: true,
      showArticleActions: true,
    });
  });
});
