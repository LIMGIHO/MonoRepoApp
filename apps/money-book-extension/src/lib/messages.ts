import type { RawTransaction } from '@packages/money/domain';

// popup → background
export type PopupRequest =
  | { type: 'AUTH_STATUS' }
  | { type: 'COLLECT_CURRENT_TAB' };

export type PopupResponse =
  | { type: 'AUTH_OK'; email: string | null }
  | { type: 'AUTH_NONE' }
  | { type: 'COLLECT_RESULT'; inserted: number; duplicates: number; total: number; bank: string }
  | { type: 'ERROR'; message: string };

// localhost 웹앱 → background (externally_connectable)
export type MonthItem = { year: number; month: number };

export type ExternalRequest =
  | { type: 'EXT_PING' }
  | { type: 'START_WOORI_COLLECTION'; accessToken: string; refreshToken: string; months: MonthItem[] }
  | { type: 'START_SHINHAN_COLLECTION'; accessToken: string; refreshToken: string; months: MonthItem[] }
  | { type: 'START_NAVERPAY_COLLECTION'; accessToken: string; refreshToken: string; months: MonthItem[] };

export type ExternalResponse =
  | { type: 'EXT_PONG'; version: string }
  | { type: 'STARTED'; tabId: number }
  | { type: 'ERROR'; message: string };

// content → background (orchestration mode 의 자동 수집)
export type ContentToBg =
  | { type: 'AUTO_SAVE'; bank: string; transactions: RawTransaction[] }
  | { type: 'COLLECTION_COMPLETE' };  // 수집 완료 → 원래 탭 포커스 + 현재 탭 닫기

export type BgToContent =
  | { type: 'SAVED'; inserted: number; duplicates: number; total: number }
  | { type: 'AUTH_NONE' }
  | { type: 'ERROR'; message: string };

// background → content (popup 흐름)
export type ContentRequest = { type: 'EXTRACT' };

export type ContentResponse =
  | { type: 'EXTRACTED'; bank: string; transactions: RawTransaction[] }
  | { type: 'NOT_SUPPORTED' };

// chrome.storage.local 의 오케스트레이션 상태
export interface OrchestrationState {
  active: boolean;
  bank: 'woori' | 'shinhan' | 'naverpay';
  startedAt: number;
  returnUrl: string;
  months: MonthItem[];  // 수집 대상 월 목록
  monthIndex: number;   // 현재 처리 중인 인덱스
  year: number;         // = months[monthIndex].year (편의용 — content script가 직접 읽음)
  month: number;        // = months[monthIndex].month
  accessToken: string;  // Supabase 세션 재초기화용 (SW 슬립 대비)
  refreshToken: string;
  querySent?: boolean;  // 조회 버튼 클릭 완료 → 이후 리다이렉트 금지
  querySentAt?: number; // 조회 버튼 클릭 시각(ms) — 빈 달 타임아웃 판정용
  tabId?: number;       // 수집 탭 ID (은행/페이 탭)
  returnTabId?: number; // 수집 완료 후 돌아갈 원래 탭 ID
}
