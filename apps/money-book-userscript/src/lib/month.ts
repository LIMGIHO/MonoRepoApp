// 수집 대상 월 판별 유틸. (확장의 lib/month.ts 와 동일 로직)
// occurredAt 은 어댑터가 KST(+09:00) 기준으로 만든 뒤 toISOString() 한 UTC 문자열.

const pad2 = (n: number) => String(n).padStart(2, '0');

/** ISO 시각(occurredAt)이 KST 기준 target 연/월에 속하는가 */
export function inTargetMonth(iso: string, year: number, month: number): boolean {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return false;

  const start = new Date(`${year}-${pad2(month)}-01T00:00:00+09:00`).getTime();
  const nextY = month === 12 ? year + 1 : year;
  const nextM = month === 12 ? 1 : month + 1;
  const end = new Date(`${nextY}-${pad2(nextM)}-01T00:00:00+09:00`).getTime();

  return t >= start && t < end;
}
