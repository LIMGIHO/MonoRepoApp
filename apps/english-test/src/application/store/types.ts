import { WordData, RewardToken } from '@application/api/types';

// 사용자 인증 상태
export interface AuthState {
  isAuthenticated: boolean;
  user: User | null;
  isLoading: boolean;
}

export interface User {
  id: string;
  email?: string;
  name?: string;
  provider: 'google' | 'apple' | 'anonymous';
}

// 단어 관련 상태
export interface WordState {
  todayWord: WordData | null;
  isLoading: boolean;
  error: string | null;
  lastFetched: string | null; // ISO string
}

// 출석 체크인 상태
export interface CheckinState {
  checkedDates: Set<string>; // YYYY-MM-DD 형식의 날짜들
  streak: number; // 연속 출석 일수
  totalDays: number; // 총 출석 일수
  lastCheckin: string | null; // 마지막 체크인 날짜
}

// 보상 토큰 상태
export interface RewardState {
  token: string | null;
  quota: number;
  expiresAt: number | null; // timestamp
  isLoading: boolean;
}

// 캐시 상태
export interface CacheState {
  words: Record<string, WordData[]>; // date -> words
  lastSync: string | null; // ISO string
  calendarVersion: string | null;
}

// 앱 설정 상태
export interface SettingsState {
  theme: 'light' | 'dark' | 'system';
  notifications: boolean;
  offlineMode: boolean;
  language: 'ko' | 'en';
}

// 전체 앱 상태
export interface AppState {
  auth: AuthState;
  word: WordState;
  checkin: CheckinState;
  reward: RewardState;
  cache: CacheState;
  settings: SettingsState;
}
