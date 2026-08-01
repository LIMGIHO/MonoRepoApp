import type { ReadingListState } from '../../domain/reader/readingList';

export function getReadingListMiniPlayer(
  state: ReadingListState
): { title: string; index: number; total: number } | null {
  if (!state.items.length) return null;
  const index = state.currentIndex >= 0 ? state.currentIndex : 0;
  const item = state.items[index] ?? state.items[0];
  return { title: item.title, index, total: state.items.length };
}
