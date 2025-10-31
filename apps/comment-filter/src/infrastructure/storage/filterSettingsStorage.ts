import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  FILTER_SETTINGS_KEY,
  FilterSettings,
  LEGACY_FILTER_BLOCKED_KEY,
  LEGACY_FILTER_FAVORITES_KEY,
  normalizeFilterSettings,
} from '../../domain/reader/filterSettings';

export async function loadFilterSettingsFromStorage(): Promise<FilterSettings> {
  try {
    const entries = await AsyncStorage.multiGet([
      FILTER_SETTINGS_KEY,
      LEGACY_FILTER_FAVORITES_KEY,
      LEGACY_FILTER_BLOCKED_KEY,
    ]);
    const map = new Map(entries);
    const rawSettings = map.get(FILTER_SETTINGS_KEY) ?? null;
    const rawFavorites = map.get(LEGACY_FILTER_FAVORITES_KEY) ?? null;
    const rawBlocked = map.get(LEGACY_FILTER_BLOCKED_KEY) ?? null;

    let base: Partial<FilterSettings> = {};
    if (rawSettings) {
      try {
        base = JSON.parse(rawSettings) as Partial<FilterSettings>;
      } catch {
        base = {};
      }
    }

    let legacyFavorites: unknown[] = [];
    if (rawFavorites) {
      try {
        const parsed = JSON.parse(rawFavorites);
        if (Array.isArray(parsed)) legacyFavorites = parsed;
      } catch {
        legacyFavorites = [];
      }
    }

    let legacyBlocked: unknown[] = [];
    if (rawBlocked) {
      try {
        const parsed = JSON.parse(rawBlocked);
        if (Array.isArray(parsed)) legacyBlocked = parsed;
      } catch {
        legacyBlocked = [];
      }
    }

    const merged = normalizeFilterSettings({
      ...base,
      favoriteUsers: [
        ...(Array.isArray(base.favoriteUsers) ? base.favoriteUsers : []),
        ...legacyFavorites,
      ],
      blockedUsers: [
        ...(Array.isArray(base.blockedUsers) ? base.blockedUsers : []),
        ...legacyBlocked,
      ],
    });

    return merged;
  } catch (error) {
    console.warn('[FilterSettingsStorage] load failed', error);
    return normalizeFilterSettings();
  }
}

export async function saveFilterSettingsToStorage(settings: FilterSettings): Promise<void> {
  try {
    const payload = JSON.stringify(settings);
    const favorites = JSON.stringify(settings.favoriteUsers ?? []);
    const blocked = JSON.stringify(settings.blockedUsers ?? []);
    await AsyncStorage.multiSet([
      [FILTER_SETTINGS_KEY, payload],
      [LEGACY_FILTER_FAVORITES_KEY, favorites],
      [LEGACY_FILTER_BLOCKED_KEY, blocked],
    ]);
  } catch (error) {
    console.warn('[FilterSettingsStorage] save failed', error);
    throw error;
  }
}
