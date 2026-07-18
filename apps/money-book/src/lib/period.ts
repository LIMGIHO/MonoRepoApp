// 가계부 월 기준일 유틸리티. 기준일 25면 "7월"은 6/25 00:00 ~ 7/25 00:00(KST)이다.

export interface PeriodLabel { year: number; month: number }

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function normalized(year: number, month: number): PeriodLabel {
  const date = new Date(Date.UTC(year, month - 1, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1 };
}

function anchorDate(year: number, month: number, anchorDay: number): { year: number; month: number; day: number } {
  const label = normalized(year, month);
  return { year: label.year, month: label.month, day: Math.min(anchorDay, daysInMonth(label.year, label.month)) };
}

function kstMidnightMs(date: { year: number; month: number; day: number }): number {
  return Date.UTC(date.year, date.month - 1, date.day) - KST_OFFSET_MS;
}

export function shiftPeriod(label: PeriodLabel, months: number): PeriodLabel {
  return normalized(label.year, label.month + months);
}

/** 종료월 라벨 기준 구간 [start, end). */
export function periodRange(label: PeriodLabel, anchorDay: number): { start: string; end: string } {
  const startLabel = shiftPeriod(label, -1);
  return {
    start: new Date(kstMidnightMs(anchorDate(startLabel.year, startLabel.month, anchorDay))).toISOString(),
    end: new Date(kstMidnightMs(anchorDate(label.year, label.month, anchorDay))).toISOString(),
  };
}

export function periodKey(label: PeriodLabel): string {
  return `${label.year}-${String(label.month).padStart(2, '0')}`;
}

export function parsePeriodKey(key: string): PeriodLabel | null {
  const match = key.match(/^(\d{4})-(\d{2})$/);
  return match ? { year: Number(match[1]), month: Number(match[2]) } : null;
}

/** 거래 시각이 속한 종료월 라벨. */
export function periodLabelOf(input: string | Date, anchorDay: number): PeriodLabel {
  const ms = (typeof input === 'string' ? new Date(input) : input).getTime();
  const kst = new Date(ms + KST_OFFSET_MS);
  const year = kst.getUTCFullYear();
  const month = kst.getUTCMonth() + 1;
  const boundary = kstMidnightMs(anchorDate(year, month, anchorDay));
  return ms >= boundary ? shiftPeriod({ year, month }, 1) : { year, month };
}

export function periodKeyOf(input: string | Date, anchorDay: number): string {
  return periodKey(periodLabelOf(input, anchorDay));
}

/** 현재 구간부터 과거 n개 종료월 라벨. */
export function recentPeriods(n: number, anchorDay: number, now: Date = new Date()): PeriodLabel[] {
  const current = periodLabelOf(now, anchorDay);
  return Array.from({ length: n }, (_, index) => shiftPeriod(current, -index));
}

export function periodMonthText(label: PeriodLabel): string {
  return `${label.month}월`;
}

/** UTC ISO 시각을 KST 기준 YYYY-MM-DD 입력값으로 변환한다. */
export function kstDateInput(input: string | Date): string {
  const ms = (typeof input === 'string' ? new Date(input) : input).getTime();
  const kst = new Date(ms + KST_OFFSET_MS);
  return `${kst.getUTCFullYear()}-${String(kst.getUTCMonth() + 1).padStart(2, '0')}-${String(kst.getUTCDate()).padStart(2, '0')}`;
}
