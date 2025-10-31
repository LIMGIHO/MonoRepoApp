import {
  FilterSettings,
  normalizeFilterSettings,
} from '../../domain/reader/filterSettings';
import {
  loadFilterSettingsFromStorage,
  saveFilterSettingsToStorage,
} from '../../infrastructure/storage/filterSettingsStorage';

export async function loadFilterSettings(): Promise<FilterSettings> {
  const stored = await loadFilterSettingsFromStorage();
  return normalizeFilterSettings(stored);
}

export async function persistFilterSettings(settings: FilterSettings): Promise<void> {
  const normalized = normalizeFilterSettings(settings);
  await saveFilterSettingsToStorage(normalized);
}

export { normalizeFilterSettings };
