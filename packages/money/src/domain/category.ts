export interface Category {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  color: string | null;
}

// RuleMatchField는 classify.ts 에서 export (bank 포함 최신 정의)
// export type RuleMatchField = 'counterparty' | 'memo';

export interface CategoryRule {
  id: string;
  userId: string;
  pattern: string;
  matchField: import('./classify').RuleMatchField;
  categoryId: string;
  priority: number;
}
