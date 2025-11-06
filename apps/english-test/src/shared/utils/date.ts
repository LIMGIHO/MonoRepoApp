/**
 * 날짜 관련 유틸리티 함수들
 * KST(한국 표준시) 기준으로 날짜를 처리합니다
 */

const KST_OFFSET = 9 * 60; // KST는 UTC+9

/**
 * KST 기준 현재 날짜를 YYYY-MM-DD 형식으로 반환합니다
 */
export function getKstDateString(date?: Date): string {
  const targetDate = date || new Date();
  
  // UTC 시간에 KST 오프셋(+9시간)을 더함
  const kstTime = new Date(targetDate.getTime() + (KST_OFFSET * 60 * 1000));
  
  const year = kstTime.getUTCFullYear();
  const month = String(kstTime.getUTCMonth() + 1).padStart(2, '0');
  const day = String(kstTime.getUTCDate()).padStart(2, '0');
  
  return `${year}-${month}-${day}`;
}

/**
 * Date 객체를 KST 기준 YYYY-MM-DD 형식으로 포맷합니다
 * (getKstDateString의 별칭)
 */
export function formatKstDate(date: Date): string {
  return getKstDateString(date);
}

/**
 * YYYY-MM-DD 형식의 문자열을 KST 기준 Date 객체로 변환합니다
 */
export function parseKstDateString(dateString: string): Date {
  const [year, month, day] = dateString.split('-').map(Number);
  
  if (!year || !month || !day) {
    throw new Error(`잘못된 날짜 형식입니다: ${dateString}`);
  }
  
  // KST 기준으로 자정(00:00:00)을 생성
  const kstDate = new Date();
  kstDate.setUTCFullYear(year, month - 1, day);
  kstDate.setUTCHours(0, 0, 0, 0);
  
  // UTC 기준으로 조정 (KST에서 9시간을 뺌)
  return new Date(kstDate.getTime() - (KST_OFFSET * 60 * 1000));
}

/**
 * 날짜 문자열이 유효한 YYYY-MM-DD 형식인지 검증합니다
 */
export function isValidDateString(dateString: string): boolean {
  const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRegex.test(dateString)) {
    return false;
  }
  
  try {
    const date = parseKstDateString(dateString);
    return !isNaN(date.getTime()) && getKstDateString(date) === dateString;
  } catch {
    return false;
  }
}

/**
 * 특정 날짜로부터 N일 전/후의 날짜를 반환합니다
 */
export function addDays(dateString: string, days: number): string {
  const date = parseKstDateString(dateString);
  date.setUTCDate(date.getUTCDate() + days);
  return getKstDateString(date);
}

/**
 * 두 날짜 사이의 일수 차이를 계산합니다
 */
export function getDaysDifference(startDate: string, endDate: string): number {
  const start = parseKstDateString(startDate);
  const end = parseKstDateString(endDate);
  const diffTime = end.getTime() - start.getTime();
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}

/**
 * 날짜 범위를 생성합니다 (시작일과 종료일 포함)
 */
export function getDateRange(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  let currentDate = startDate;
  
  while (currentDate <= endDate) {
    dates.push(currentDate);
    currentDate = addDays(currentDate, 1);
  }
  
  return dates;
}

/**
 * 현재 날짜 기준으로 특정 기간의 날짜 범위를 생성합니다
 */
export function getDateRangeFromToday(period: 'week' | 'month' | 'year'): {
  start: string;
  end: string;
  dates: string[];
} {
  const today = getKstDateString();
  let start: string;
  
  switch (period) {
    case 'week':
      start = addDays(today, -6); // 오늘 포함 7일
      break;
    case 'month':
      start = addDays(today, -29); // 오늘 포함 30일
      break;
    case 'year':
      start = addDays(today, -364); // 오늘 포함 365일
      break;
    default:
      throw new Error(`지원하지 않는 기간입니다: ${period}`);
  }
  
  const dates = getDateRange(start, today);
  
  return {
    start,
    end: today,
    dates,
  };
}

/**
 * 날짜를 사용자 친화적인 형식으로 포맷팅합니다
 */
export function formatDateForDisplay(dateString: string): string {
  const date = parseKstDateString(dateString);
  const today = getKstDateString();
  
  if (dateString === today) {
    return '오늘';
  }
  
  if (dateString === addDays(today, -1)) {
    return '어제';
  }
  
  if (dateString === addDays(today, 1)) {
    return '내일';
  }
  
  // 한국어 날짜 형식 (예: 12월 25일)
  const month = date.getUTCMonth() + 1;
  const day = date.getUTCDate();
  
  return `${month}월 ${day}일`;
}

/**
 * 윤년인지 확인합니다
 */
export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || (year % 400 === 0);
}

/**
 * 특정 년도의 총 일수를 반환합니다
 */
export function getDaysInYear(year: number): number {
  return isLeapYear(year) ? 366 : 365;
}
