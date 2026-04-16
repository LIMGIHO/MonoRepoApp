const normalizeList = (list?: unknown[]): string[] =>
  Array.from(
    new Set(
      (Array.isArray(list) ? list : [])
        .map((name) => (typeof name === 'string' ? name.trim() : ''))
        .filter(Boolean)
    )
  );

export type FilterSettings = {
  minLikes: number;
  enableLikeFilter: boolean;
  enableUserFilter: boolean;
  blockedUsers: string[];
  ownerOnly: boolean;
  enableSearchFilter: boolean;
  searchKeyword: string;
  enablePostSearchFilter: boolean;
  postSearchKeyword: string;
  enablePostSearchDeepScan: boolean;
  enableFavoriteFilter: boolean;
  favoriteUsers: string[];
};

export const FILTER_SETTINGS_KEY = '@filter_settings';
export const LEGACY_FILTER_FAVORITES_KEY = '@filter_settings_favorites';
export const LEGACY_FILTER_BLOCKED_KEY = '@filter_settings_blocked';

export const DEFAULT_FILTER_SETTINGS: FilterSettings = {
  minLikes: 20,
  enableLikeFilter: false,
  enableUserFilter: false,
  blockedUsers: [],
  ownerOnly: false,
  enableSearchFilter: false,
  searchKeyword: '',
  enablePostSearchFilter: false,
  postSearchKeyword: '',
  enablePostSearchDeepScan: false,
  enableFavoriteFilter: false,
  favoriteUsers: [],
};

export const normalizeFilterSettings = (
  input?: Partial<FilterSettings>
): FilterSettings => {
  const base = { ...DEFAULT_FILTER_SETTINGS, ...(input ?? {}) };
  const minLikes = parseInt(
    String(base.minLikes ?? DEFAULT_FILTER_SETTINGS.minLikes),
    10
  );

  return {
    ...base,
    minLikes:
      Number.isFinite(minLikes) && minLikes >= 0
        ? minLikes
        : DEFAULT_FILTER_SETTINGS.minLikes,
    blockedUsers: normalizeList(base.blockedUsers),
    favoriteUsers: normalizeList(base.favoriteUsers),
    searchKeyword:
      typeof base.searchKeyword === 'string'
        ? base.searchKeyword.trim()
        : '',
    postSearchKeyword:
      typeof base.postSearchKeyword === 'string'
        ? base.postSearchKeyword.trim()
        : '',
    enablePostSearchDeepScan: !!base.enablePostSearchDeepScan,
  };
};
