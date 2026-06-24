'use client';

import { createContext, useContext, useMemo } from 'react';
import type { CategoryKey } from '@packages/money/domain';

export interface UserCategory {
  key: string;
  label: string;
  color: string;
  excluded: boolean;
  sort_order: number;
  /** 카테고리별 월 고정 예산(배정액, 원). null이면 미설정. */
  monthly_budget?: number | null;
}

interface CategoriesContextValue {
  list: UserCategory[];
  map: Record<string, UserCategory>;
  getMeta: (key: string | null | undefined) => UserCategory;
  isExcluded: (key: string | null | undefined) => boolean;
  /** 자동분류 함수가 반환한 key가 사용자 카테고리에 없을 때 폴백 */
  resolveOrEtc: (key: CategoryKey | string | null | undefined) => string;
}

const FALLBACK: UserCategory = {
  key: 'etc',
  label: '기타',
  color: '#94a3b8',
  excluded: false,
  sort_order: 99,
};

const CategoriesContext = createContext<CategoriesContextValue | null>(null);

export function CategoriesProvider({
  list,
  children,
}: {
  list: UserCategory[];
  children: React.ReactNode;
}) {
  const value = useMemo<CategoriesContextValue>(() => {
    const map: Record<string, UserCategory> = {};
    for (const c of list) map[c.key] = c;

    const etc = map.etc ?? FALLBACK;

    const getMeta = (key: string | null | undefined) => {
      if (key && map[key]) return map[key];
      return etc;
    };

    return {
      list,
      map,
      getMeta,
      isExcluded: (key) => !!getMeta(key).excluded,
      resolveOrEtc: (key) => (key && map[key] ? key : etc.key),
    };
  }, [list]);

  return (
    <CategoriesContext.Provider value={value}>
      {children}
    </CategoriesContext.Provider>
  );
}

export function useCategories(): CategoriesContextValue {
  const ctx = useContext(CategoriesContext);
  if (!ctx) {
    throw new Error('useCategories must be used within <CategoriesProvider>');
  }
  return ctx;
}
