import {
  addReadingItem,
  type ReadingListItem,
  type ReadingListState,
} from '../../domain/reader/readingList';

export function resolveReadingListTitle(input: { extractedTitle?: string; headerTitle?: string }): string {
  return input.extractedTitle?.trim() || input.headerTitle?.trim() || '제목 없는 글';
}

export function prepareReadingListPlayback(state: ReadingListState, item: ReadingListItem) {
  const existingIndex = state.items.findIndex((entry) => entry.url === item.url);
  if (existingIndex >= 0) {
    const existing = state.items[existingIndex];
    const titleCanBeImproved = existing.title === '제목 없는 글' && item.title !== '제목 없는 글';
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
