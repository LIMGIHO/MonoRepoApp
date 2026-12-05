'use client';

import { useEffect, useRef, useState } from 'react';

// ── 유저스크립트(Tampermonkey) 연동 공유 모듈 ────────────────────
//   웹앱 → 유저스크립트:  { source:'moneybook-app', type:'mb:ping'|'mb:collect', ... }
//   유저스크립트 → 웹앱:  { source:'moneybook-userscript', type:'mb:ready'|'mb:pong'|'mb:started', ... }
export const APP = 'moneybook-app';
export const US = 'moneybook-userscript';

// .user.js 설치 주소 (build.mjs 가 public/ 으로 복사) — Tampermonkey 가 가로채 설치창을 띄움
export const INSTALL_URL = '/money-book.user.js';
// 최신 유저스크립트 버전 — ⚠️ money-book-userscript/package.json 의 version 을 올릴 때 함께 올릴 것.
//   (설치된 dataset 버전과 비교해 "업데이트 필요" 여부를 판정)
export const LATEST_USERSCRIPT_VERSION = '0.0.17';

// 버전별 변경내역 — ⚠️ LATEST_USERSCRIPT_VERSION 을 올릴 때 최상단에 새 항목을 추가할 것.
//   (업데이트 안내에서 "이번 업데이트 내용"으로 노출. 최신 버전이 배열 맨 앞.)
export interface ChangelogEntry {
  version: string;
  date: string;
  notes: string[];
}
export const USERSCRIPT_CHANGELOG: ChangelogEntry[] = [
  {
    version: '0.0.18',
    date: '2026-12-05',
    notes: ['우리은행 거래 시각의 초 단위 여부를 서버에 전달해 재수집 중복을 줄입니다.'],
  },
  {
    version: '0.0.4',
    date: '2026-06-24',
    notes: [
      '우리은행 수집 시 거래내역이 다 그려지기 전에 다음 달로 넘어가 일부 건이 누락되던 문제 수정 (렌더 안정화 후 저장)',
      '로컬 개발용: 모든 localhost 포트에서 동작하도록 @match 확대',
    ],
  },
  {
    version: '0.0.3',
    date: '2026-06-14',
    notes: [
      '세션 만료 시 무한 반복되던 문제 수정 (자동으로 멈추고 안내)',
      '토큰이 만료돼도 자동 갱신해 수집이 끊기지 않도록 개선',
      '수집 완료 후 은행 탭 자동 종료 → 가계부 탭 1개만 유지',
    ],
  },
];
// Tampermonkey 의 웹스토어 확장 ID — 스토어 설치 시 모든 사용자 동일(개발자 키에서 고정 파생)
// (Violentmonkey 는 아직 Manifest V2 라 Chrome 에서 비활성화되어 Tampermonkey 사용)
export const TAMPERMONKEY_EXT_ID = 'dhdgffkkebhmkfjojejmpbldmpobfkfo';
// 본체 설치 — Chrome 웹스토어 상세페이지 직링크 ("Chrome에 추가" 바로 노출)
export const TAMPERMONKEY_URL = `https://chromewebstore.google.com/detail/tampermonkey/${TAMPERMONKEY_EXT_ID}`;
// "사용자 스크립트 허용" 토글이 있는 확장 상세페이지 딥링크.
// 웹페이지에서 클릭 이동은 차단되므로 복사 → 주소창 붙여넣기 용도.
export const TAMPERMONKEY_SETTINGS_URL = `chrome://extensions/?id=${TAMPERMONKEY_EXT_ID}`;

export interface UsMsg {
  source: typeof US;
  type: string;
  version?: string;
  bank?: string;
  message?: string;
}

export function isUsMsg(d: unknown): d is UsMsg {
  return !!d && typeof d === 'object' && (d as { source?: unknown }).source === US;
}

/** 유저스크립트가 설치되어 있으면 documentElement.dataset.mbUserscript 가 채워져 있다. */
export function detectInstalled(): boolean {
  if (typeof document === 'undefined') return false;
  return !!document.documentElement.dataset.mbUserscript;
}

/** 현재 설치된 유저스크립트 버전 (dataset 표식 = 설치 버전). 미설치면 null */
export function getInstalledVersion(): string | null {
  if (typeof document === 'undefined') return null;
  return document.documentElement.dataset.mbUserscript ?? null;
}

/** 두 버전 비교: a<b → -1, a==b → 0, a>b → 1 */
function cmpVersion(a: string, b: string): number {
  const parse = (v: string) => v.split('.').map((n) => parseInt(n, 10) || 0);
  const pa = parse(a);
  const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x < y) return -1;
    if (x > y) return 1;
  }
  return 0;
}

/** 설치된 버전이 최신(LATEST_USERSCRIPT_VERSION)보다 낮으면 true */
export function isUserscriptOutdated(installed?: string | null): boolean {
  if (!installed) return false;
  return cmpVersion(installed, LATEST_USERSCRIPT_VERSION) < 0;
}

/** 설치 버전보다 높은 버전들의 변경내역만 반환 (최신순). 미설치/최신이면 빈 배열. */
export function getChangesSince(installed?: string | null): ChangelogEntry[] {
  if (!installed) return [];
  return USERSCRIPT_CHANGELOG.filter((e) => cmpVersion(e.version, installed) > 0);
}

export type UserscriptStatus = 'detecting' | 'ready' | 'no_userscript';

/** 유저스크립트 설치 여부 감지 훅 (dataset 표식 + ping/pong + 짧은 폴링). */
export function useUserscript(): UserscriptStatus {
  const [status, setStatus] = useState<UserscriptStatus>('detecting');
  const readyRef = useRef(false);

  useEffect(() => {
    setStatus('detecting');
    readyRef.current = false;

    const markReady = () => {
      if (readyRef.current) return;
      readyRef.current = true;
      setStatus('ready');
    };

    // 1) 이미 설치 표식이 있으면 즉시 ready
    if (detectInstalled()) {
      markReady();
      return;
    }

    // 2) mb:ready / mb:pong 수신 대기 + ping 전송
    const onMsg = (ev: MessageEvent) => {
      if (ev.source !== window) return;
      if (!isUsMsg(ev.data)) return;
      if (ev.data.type === 'mb:ready' || ev.data.type === 'mb:pong') markReady();
    };
    window.addEventListener('message', onMsg);
    window.postMessage({ source: APP, type: 'mb:ping' }, location.origin);

    // dataset 이 늦게 채워질 수도 있어 짧게 재확인
    const poll = setInterval(() => {
      if (detectInstalled()) markReady();
    }, 300);

    const timer = setTimeout(() => {
      if (!readyRef.current) setStatus('no_userscript');
    }, 2500);

    return () => {
      window.removeEventListener('message', onMsg);
      clearInterval(poll);
      clearTimeout(timer);
    };
  }, []);

  return status;
}

// ── 설치/업데이트 후 자동 새로고침 ──────────────────────────────
// Tampermonkey 는 이미 열린 탭에 새 스크립트를 즉시 주입하지 않으므로, 새 버전을
// 설치해도 새로고침 전까지는 dataset(설치 버전)이 옛 버전 그대로다 → "업데이트 필요"
// 배너가 사라지지 않는다. 그래서 설치/업데이트 링크 클릭 시 플래그를 남기고,
// 사용자가 탭으로 돌아오는 순간 1회만 자동 새로고침해 설치 버전을 갱신한다.
const PENDING_UPDATE_KEY = 'mb_us_pending_update';

/** 설치/업데이트 링크 클릭 시 호출 — 탭 복귀 시 1회 자동 새로고침을 예약. */
export function markUserscriptUpdating(): void {
  try {
    sessionStorage.setItem(PENDING_UPDATE_KEY, '1');
  } catch {
    /* ignore */
  }
}

/** 다른 탭에서 설치/업데이트를 마치고 돌아오면 1회 자동 새로고침. */
export function useReloadAfterUpdate(): void {
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible') return;
      let pending = false;
      try {
        pending = sessionStorage.getItem(PENDING_UPDATE_KEY) === '1';
      } catch {
        /* ignore */
      }
      if (!pending) return;
      // reload 직전에 플래그 제거 → 설치를 안 했어도 무한 새로고침 루프 방지(1회만).
      try {
        sessionStorage.removeItem(PENDING_UPDATE_KEY);
      } catch {
        /* ignore */
      }
      location.reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
}
