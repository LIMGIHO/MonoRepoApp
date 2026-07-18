// 은행별 월 자동분류 — "은행 기본 카테고리" + "월별 적용 토글(앞으로 전파)".
// DB 에 굽지 않고 표시 시점에 계산한다. 되돌리기 = 토글 해제/기본값 삭제.

export interface BankDefaultRow {
  bank: string;
  category_key: string;
}
export interface BankToggleRow {
  bank: string;
  period_key: string; // 'YYYY-MM'
  enabled: boolean;
}

export interface BankAutoConfig {
  defaults: Map<string, string>; // bank -> category_key
  // bank -> period_key 오름차순 정렬된 변경점들
  toggles: Map<string, { periodKey: string; enabled: boolean }[]>;
}

export function buildBankAutoConfig(
  defaults: BankDefaultRow[],
  toggles: BankToggleRow[],
): BankAutoConfig {
  const dMap = new Map<string, string>();
  for (const d of defaults) dMap.set(d.bank, d.category_key);

  const tMap = new Map<string, { periodKey: string; enabled: boolean }[]>();
  for (const t of toggles) {
    const arr = tMap.get(t.bank) ?? [];
    arr.push({ periodKey: t.period_key, enabled: t.enabled });
    tMap.set(t.bank, arr);
  }
  for (const arr of tMap.values()) arr.sort((a, b) => a.periodKey.localeCompare(b.periodKey));

  return { defaults: dMap, toggles: tMap };
}

/** (은행, 기준일-월) 의 적용 여부 — 그 월 이하 가장 최근 변경점. 없으면 false(미적용). */
export function isBankEnabled(bank: string, periodKey: string, cfg: BankAutoConfig): boolean {
  const arr = cfg.toggles.get(bank);
  if (!arr || arr.length === 0) return false;
  let enabled = false;
  for (const t of arr) {
    if (t.periodKey <= periodKey) enabled = t.enabled;
    else break;
  }
  return enabled;
}

/** (은행, 기준일-월) 에 적용될 자동 카테고리. 미적용/기본값없음이면 null. */
export function bankAutoCategory(
  bank: string | null,
  periodKey: string,
  cfg: BankAutoConfig,
): string | null {
  if (!bank) return null;
  if (!isBankEnabled(bank, periodKey, cfg)) return null;
  return cfg.defaults.get(bank) ?? null;
}
