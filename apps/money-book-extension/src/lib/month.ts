// 수집 대상 월 판별 유틸.
//
// 스크래퍼가 화면에 떠 있는 표를 무조건 저장하던 버그(기본 표/이전 달 잔존 표가
// 한 달의 슬롯을 가로채 해당 월이 통째로 누락)를 막기 위해, 파싱된 거래가
// "지금 조회하려던 달"에 속하는지 검증하는 데 쓴다.
//
// occurredAt 은 어댑터가 KST(+09:00) 기준으로 만든 뒤 toISOString() 한 UTC 문자열.
// 따라서 월 경계도 KST 기준으로 비교해야 한다.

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
