import {
  addReadingItem,
  type ReadingListItem,
  type ReadingListState,
} from '../../domain/reader/readingList';

export function resolveReadingListTitle(input: { extractedTitle?: string; headerTitle?: string }): string {
  return input.headerTitle?.trim() || input.extractedTitle?.trim() || '제목 없는 글';
}

export function isFallbackReadingListTitle(title: string): boolean {
  return title === '제목 없는 글' || title === '블로그';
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
