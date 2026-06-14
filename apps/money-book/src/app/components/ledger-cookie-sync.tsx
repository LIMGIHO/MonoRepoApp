'use client';

import { useEffect } from 'react';

/**
 * 현재 선택된 가계부(ledgerId)를 쿠키에 저장한다.
 * - 서버 컴포넌트는 렌더 중 쿠키를 쓸 수 없으므로 클라이언트에서 기록.
 * - 다음 접속 시(URL 파라미터 없이) 서버가 이 쿠키를 읽어 기본 가계부로 사용 → 선택 유지.
 * - dashboard/transactions가 같은 쿠키명을 공유하므로 한쪽에서 고른 가계부가 양쪽에 반영됨.
 */
export const LEDGER_COOKIE = 'mb_ledger';

export function LedgerCookieSync({ ledgerId }: { ledgerId: string }) {
  useEffect(() => {
    if (!ledgerId) return;
    // 1년 보관, 전체 경로
    document.cookie = `${LEDGER_COOKIE}=${ledgerId}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [ledgerId]);

  return null;
}
