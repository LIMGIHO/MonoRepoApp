import type { UserCategoryRule } from '@packages/money/domain';
import type { RuleRow } from '../app/components/transaction-list';

/** 두 화면에서 금액 조건과 합계 제외를 포함한 동일한 규칙을 사용한다. */
export function toUserRule(r: RuleRow): UserCategoryRule {
  return {
    id: r.id,
    pattern: r.pattern,
    matchField: r.match_field,
    matchType: r.match_type,
    categoryKey: r.category_key ?? 'etc',
    enabled: r.enabled,
    priority: r.priority,
    amountMin: r.amount_min ?? null,
    amountMax: r.amount_max ?? null,
    excludeFromTotal: !!r.exclude_from_total,
  };
}
