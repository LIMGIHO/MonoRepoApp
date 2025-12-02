export const dateKeyToUtcDate = (dateKey: string): Date => {
  const [year, month, day] = dateKey.split('-').map((value) => Number.parseInt(value, 10));
  return new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
};

export const formatDisplayDate = (dateKey: string): string => {
  const date = dateKeyToUtcDate(dateKey);
  return `${date.getUTCFullYear()}년 ${date.getUTCMonth() + 1}월 ${date.getUTCDate()}일`;
};

export const getTodayKey = (): string => {
  const now = new Date();

  try {
    // Use Intl.DateTimeFormat which reliably uses the system's timezone
    // en-CA format is YYYY-MM-DD
    const formatter = new Intl.DateTimeFormat('en-CA', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    });

    return formatter.format(now);
  } catch (e) {
    // Fallback to offset method
    const offsetMs = now.getTimezoneOffset() * 60 * 1000;
    const localDate = new Date(now.getTime() - offsetMs);

    const year = localDate.getUTCFullYear();
    const month = String(localDate.getUTCMonth() + 1).padStart(2, '0');
    const day = String(localDate.getUTCDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }
};

export const formatCountdown = (seconds: number): string => {
  const minutes = Math.floor(seconds / 60);
  const rests = seconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rests).padStart(2, '0')}`;
};

export const makeSetKey = (exerciseId: string, setId: string): string => `${exerciseId}:${setId}`;

export const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), max);

export const formatTimeHM = (timestamp?: number | null): string => {
  if (!timestamp) {
    return '-';
  }
  const date = new Date(timestamp);
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
};

export const formatDurationLabel = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, '0')}분 ${String(secs).padStart(2, '0')}초`;
};
