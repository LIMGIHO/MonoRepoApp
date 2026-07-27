import type { ReadingListState } from '../../domain/reader/readingList';
import {
  loadReadingListFromStorage,
  saveReadingListToStorage,
} from '../../infrastructure/storage/readingListStorage';

export async function loadReadingList(): Promise<ReadingListState> {
  return loadReadingListFromStorage();
}

export async function persistReadingList(state: ReadingListState): Promise<void> {
  await saveReadingListToStorage(state);
}
