// API 응답 타입 정의
export type WordSource = 'oewn' | 'mw' | 'britannica' | 'custom';
export interface WordData {
  date: string;
  word: string;
  pos?: string;
  glossShort?: string;
  meanings?: string[];  // ✅ 한글 의미 추가
  examples?: string[];  // ✅ 영어 예문 추가
  ipa?: string;  // ✅ 발음 기호 추가
  url?: string;
  source?: WordSource;
  updatedAt?: number;
}

export interface ApiResponse<T> {
  meta: {
    tz: string;
  };
  data: T;
}

export interface ErrorResponse {
  code: string;
  message: string;
}

export interface RewardToken {
  token: string;
  quota: number;
  exp: number;
}

// API 요청 타입
export interface WordsRangeParams extends Record<string, string> {
  start: string;
  end: string;
}

export interface WordsBulkParams {
  dates: string[];
  rewardToken?: string;
}

export interface ClaimRewardParams {
  turnstileToken: string;
}
