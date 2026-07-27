import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  createReadingListState,
  normalizeReadingListState,
  READING_LIST_STORAGE_KEY,
  type ReadingListState,
} from '../../domain/reader/readingList';

export async function loadReadingListFromStorage(): Promise<ReadingListState> {
  try {
    const raw = await AsyncStorage.getItem(READING_LIST_STORAGE_KEY);
    if (!raw) return createReadingListState();
    return normalizeReadingListState(JSON.parse(raw));
  } catch (error) {
    console.warn('[ReadingListStorage] load failed', error);
    return createReadingListState();
  }
}

export async function saveReadingListToStorage(state: ReadingListState): Promise<void> {
  try {
    await AsyncStorage.setItem(READING_LIST_STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.warn('[ReadingListStorage] save failed', error);
    throw error;
  }
}
