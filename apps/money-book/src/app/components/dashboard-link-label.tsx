'use client';

import { useLinkStatus } from 'next/link';

export function DashboardLinkLabel() {
  const { pending } = useLinkStatus();
  return (
    <span className="mb-dashboard-link-label" aria-busy={pending}>
      대시보드
      {pending && <span className="mb-loading-indicator" role="status" aria-label="대시보드를 불러오는 중" />}
    </span>
  );
}
