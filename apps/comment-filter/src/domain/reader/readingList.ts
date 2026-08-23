export const READING_LIST_STORAGE_KEY = '@comment-filter/reading-list/v1';

export type ReadingListItem = {
  id: string;
  url: string;
  title: string;
  author: string;
  content: string;
  addedAt: number;
};

export type ReadingListState = {
  items: ReadingListItem[];
  currentIndex: number;
};

export type ReadingListMoveDirection = 'up' | 'down';

export function createReadingListState(): ReadingListState {
  return { items: [], currentIndex: -1 };
}

export function clearReadingList(_state?: ReadingListState): ReadingListState {
  return createReadingListState();
}

export function addReadingItem(state: ReadingListState, item: ReadingListItem): ReadingListState {
  if (state.items.some((entry) => entry.url === item.url)) return state;
  return { ...state, items: [...state.items, item] };
}

export function removeReadingItem(state: ReadingListState, id: string): ReadingListState {
  const removedIndex = state.items.findIndex((item) => item.id === id);
  if (removedIndex < 0) return state;

  const items = state.items.filter((item) => item.id !== id);
  if (items.length === 0) return { items, currentIndex: -1 };
  if (removedIndex < state.currentIndex) return { items, currentIndex: state.currentIndex - 1 };
  if (removedIndex === state.currentIndex) {
    return { items, currentIndex: Math.min(state.currentIndex, items.length - 1) };
  }
  return { items, currentIndex: state.currentIndex };
}

export function moveReadingItem(
  state: ReadingListState,
  index: number,
  direction: ReadingListMoveDirection
): ReadingListState {
  const targetIndex = direction === 'up' ? index - 1 : index + 1;
  if (index < 0 || index >= state.items.length || targetIndex < 0 || targetIndex >= state.items.length) {
    return state;
  }

  const items = [...state.items];
  const [item] = items.splice(index, 1);
  items.splice(targetIndex, 0, item);

  const currentIndex =
    state.currentIndex === index
      ? targetIndex
      : state.currentIndex === targetIndex
        ? index
        : state.currentIndex;
  return { items, currentIndex };
}

export function setReadingListCurrentIndex(state: ReadingListState, currentIndex: number): ReadingListState {
  if (currentIndex < 0 || currentIndex >= state.items.length) return { ...state, currentIndex: -1 };
  return { ...state, currentIndex };
}

export function normalizeReadingListState(value: unknown): ReadingListState {
  if (!value || typeof value !== 'object') return createReadingListState();
  const raw = value as Partial<ReadingListState>;
  const items = Array.isArray(raw.items)
    ? raw.items.flatMap((item): ReadingListItem[] => {
        if (!item || typeof item !== 'object') return [];
        const candidate = item as Partial<ReadingListItem>;
        const isValid = [candidate.id, candidate.url, candidate.title, candidate.content].every(
          (field) => typeof field === 'string' && field.trim().length > 0
        ) && typeof candidate.addedAt === 'number';
        if (!isValid) return [];
        return [{
          ...candidate,
          author: typeof candidate.author === 'string' ? candidate.author : '',
        } as ReadingListItem];
      })
    : [];
  const currentIndex =
    typeof raw.currentIndex === 'number' && raw.currentIndex >= 0 && raw.currentIndex < items.length
      ? raw.currentIndex
      : -1;
  return { items, currentIndex };
}
