/**
 * 시간 기반 운동(metricType === 'time')의 값은 내부적으로 초 단위 정수로 다룬다.
 * 사용자에게는 분:초(1시간 이상이면 시:분:초)로 보여주고, 같은 형식으로 입력받는다.
 */

export const formatSecondsAsClock = (totalSeconds: number): string => {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return '0:00';
  }
  const total = Math.floor(totalSeconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

/**
 * "1:30"(분:초), "1:01:30"(시:분:초), "90"(초)을 모두 초로 해석한다.
 * 형식이 맞지 않으면 null을 돌려주어 호출부가 이전 값을 유지하도록 한다.
 */
export const parseClockToSeconds = (text: string): number | null => {
  const cleaned = text.trim().replace(/\s/g, '');
  if (!cleaned) {
    return null;
  }

  if (cleaned.includes(':')) {
    const parts = cleaned.split(':');
    if (parts.length < 2 || parts.length > 3) {
      return null;
    }
    const numbers = parts.map((part) => (/^\d+$/.test(part) ? Number.parseInt(part, 10) : Number.NaN));
    if (numbers.some((value) => Number.isNaN(value))) {
      return null;
    }
    const seconds =
      parts.length === 2
        ? numbers[0] * 60 + numbers[1]
        : numbers[0] * 3600 + numbers[1] * 60 + numbers[2];
    return seconds >= 0 ? seconds : null;
  }

  if (!/^\d+$/.test(cleaned)) {
    return null;
  }
  const seconds = Number.parseInt(cleaned, 10);
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : null;
};
