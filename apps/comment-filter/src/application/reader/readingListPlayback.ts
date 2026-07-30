import {
  addReadingItem,
  setReadingListCurrentIndex,
  type ReadingListItem,
  type ReadingListState,
} from '../../domain/reader/readingList';

export function resolveReadingListTitle(input: { extractedTitle?: string; headerTitle?: string }): string {
  return input.headerTitle?.trim() || input.extractedTitle?.trim() || '제목 없는 글';
}

export function isFallbackReadingListTitle(title: string): boolean {
  return title === '제목 없는 글' || title === '블로그';
}

/**
 * 서비스가 알려준 글의 id로 현재 위치를 맞춘다. 목록은 재생 중에도 순서가 바뀌므로
 * 서비스의 큐 인덱스를 그대로 쓰면 방금 옮긴 글이 재생 중인 것처럼 보인다.
 */
export function syncPlaybackPosition(
  state: ReadingListState,
  event: { currentId?: string }
): ReadingListState {
  if (!event.currentId) return state;
  return setReadingListCurrentIndex(
    state,
    state.items.findIndex((item) => item.id === event.currentId)
  );
}

export function prepareReadingListPlayback(state: ReadingListState, item: ReadingListItem) {
  const existingIndex = state.items.findIndex((entry) => entry.url === item.url);
  if (existingIndex >= 0) {
    const existing = state.items[existingIndex];
    const titleCanBeImproved = isFallbackReadingListTitle(existing.title) && !isFallbackReadingListTitle(item.title);
    if (!titleCanBeImproved) return { state, index: existingIndex, added: false };

    return {
      state: {
        ...state,
        items: state.items.map((entry, index) =>
          index === existingIndex ? { ...entry, title: item.title } : entry
        ),
      },
      index: existingIndex,
      added: false,
    };
  }

  const next = addReadingItem(state, item);
  return {
    state: next,
    index: next.items.findIndex((entry) => entry.url === item.url),
    added: true,
  };
}
