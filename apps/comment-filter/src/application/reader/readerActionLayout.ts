export type ReaderActionPageKind = 'post' | 'comment' | 'list' | 'other';

export interface ReaderActionLayout {
  showHeaderSearch: boolean;
  showFloatingReadingList: boolean;
  showFloatingRead: boolean;
  showArticleActions: boolean;
  showMoreMenu: boolean;
}

export function getReaderActionLayout(input: {
  pageKind: ReaderActionPageKind;
  canUsePostListActions: boolean;
}): ReaderActionLayout {
  const isPost = input.pageKind === 'post';

  return {
    showHeaderSearch: input.canUsePostListActions,
    showFloatingReadingList: input.canUsePostListActions,
    showFloatingRead: isPost,
    showArticleActions: isPost,
    showMoreMenu: true,
  };
}
