import { apiClient } from './client';
import { ENDPOINTS } from './config';
import {
  ApiResponse,
  WordData,
  WordsRangeParams,
  WordsBulkParams,
  ClaimRewardParams,
  RewardToken,
} from './types';

/**
 * 특정 날짜의 단어를 조회합니다
 */
export async function getWord(date: string): Promise<WordData[]> {
  const response = await apiClient.get<ApiResponse<WordData[]>>(
    ENDPOINTS.WORD,
    { date }
  );
  return response.data;
}

/**
 * 날짜 범위의 단어들을 조회합니다
 */
export async function getWordsRange(params: WordsRangeParams): Promise<WordData[]> {
  const response = await apiClient.get<ApiResponse<WordData[]>>(
    ENDPOINTS.WORDS,
    params
  );
  return response.data;
}

/**
 * 여러 날짜의 단어들을 일괄 조회합니다
 */
export async function getWordsBulk(params: WordsBulkParams): Promise<WordData[]> {
  const queryParams: Record<string, string> = {
    dates: params.dates.join(','),
  };
  
  if (params.rewardToken) {
    queryParams.reward_token = params.rewardToken;
  }

  const response = await apiClient.get<ApiResponse<WordData[]>>(
    ENDPOINTS.WORDS_BULK,
    queryParams
  );
  return response.data;
}

/**
 * 보상 토큰을 요청합니다
 */
export async function claimReward(params: ClaimRewardParams): Promise<RewardToken> {
  const response = await apiClient.post<RewardToken>(
    ENDPOINTS.REWARD_CLAIM,
    { turnstile_token: params.turnstileToken }
  );
  return response;
}

/**
 * API 서버 상태를 확인합니다
 */
export async function checkHealth(): Promise<{ ok: boolean }> {
  return apiClient.get<{ ok: boolean }>(ENDPOINTS.HEALTH);
}

// 모든 API 함수를 하나의 객체로 export
export const api = {
  getWord,
  getWordsRange,
  getWordsBulk,
  claimReward,
  checkHealth,
};

// 타입들도 re-export
export * from './types';
export { ApiError, NetworkError } from './client';
