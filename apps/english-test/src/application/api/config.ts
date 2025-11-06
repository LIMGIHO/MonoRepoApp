import Constants from 'expo-constants';

// API 기본 설정
export const API_CONFIG = {
  BASE_URL: process.env.EXPO_PUBLIC_API_BASE || 
            process.env.API_BASE || 
            'http://localhost:8787',
  TIMEOUT: 10000,
  RETRY_COUNT: 1,
  RETRY_DELAY: 1000,
} as const;

// 엔드포인트 정의
export const ENDPOINTS = {
  HEALTH: '/health',
  WORD: '/api/word',
  WORDS: '/api/words',
  WORDS_BULK: '/api/words/bulk',
  REWARD_CLAIM: '/reward/claim',
  META_VERSION: '/meta/version',
  META_DELTA: '/meta/delta',
} as const;

// HTTP 헤더
export const DEFAULT_HEADERS = {
  'Content-Type': 'application/json',
  'Accept': 'application/json',
} as const;
