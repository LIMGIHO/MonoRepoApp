export type ReaderActionPageKind = 'post' | 'comment' | 'list' | 'other';

export interface ReaderActionLayout {
  showHeaderSearch: boolean;
  showHeaderReadingList: boolean;
  showHeaderPlaylistCapture: boolean;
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
    showHeaderReadingList: false,
    showHeaderPlaylistCapture: input.canUsePostListActions,
    showHeaderFilter: true,
    showReadingListCapture: input.canUsePostListActions,
    showFloatingReadingList: false,
    showFloatingRead: isPost,
    showMoreMenu: true,
  };
}
