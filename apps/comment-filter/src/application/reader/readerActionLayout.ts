export type ReaderActionPageKind = 'post' | 'comment' | 'list' | 'other';

export interface ReaderActionLayout {
  showHeaderSearch: boolean;
  showHeaderReadingList: boolean;
  showHeaderFilter: boolean;
  showReadingListCapture: boolean;
  showFloatingReadingList: boolean;
  showFloatingRead: boolean;
  showMoreMenu: boolean;
}

export function getReaderActionLayout(input: {
  pageKind: ReaderActionPageKind;
  canUsePostListActions: boolean;
}): ReaderActionLayout {
  const isPost = input.pageKind === 'post';

  return {
    showHeaderSearch: input.canUsePostListActions,
    showHeaderReadingList: true,
    showHeaderFilter: true,
    showReadingListCapture: input.canUsePostListActions,
    showFloatingReadingList: false,
    showFloatingRead: isPost,
    showMoreMenu: true,
  };
}
