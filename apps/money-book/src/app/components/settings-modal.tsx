'use client';

import { useEffect, useState } from 'react';
import { CategoriesManager } from './categories-manager';
import { BankCategorySettings } from './bank-category-settings';
import { InternalTransferSetting } from './internal-transfer-setting';
import { SharedAccessSection } from './shared-access-section';
import { RuleSettings, type RuleSettingRow } from './rule-settings';
import { AnchorSettings } from './anchor-settings';

export interface SettingsModalProps {
  userId: string;
  ledgerId: string;
  canEdit: boolean;
  bankDefaults: { bank: string; category_key: string }[];
  autoInternalTransfer: boolean;
  rules: RuleSettingRow[];
  anchorDay: number;
}

type TabKey = 'category' | 'rules' | 'anchor' | 'bank' | 'internal' | 'shared';

const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: 'category', label: '카테고리 관리', hint: '카테고리 이름·색상·합계 제외 여부' },
  { key: 'rules', label: '분류 규칙', hint: '상대처·메모에 따라 적용할 카테고리 규칙' },
  { key: 'anchor', label: '월 기준일', hint: '대시보드 월별 집계의 시작일' },
  { key: 'bank', label: '은행 자동분류', hint: '은행별 기본 카테고리' },
  { key: 'internal', label: '내 계좌이체', hint: '같은 금액 입출금 쌍 자동 제외' },
  { key: 'shared', label: '같이 보기', hint: '다른 사람과 가계부 공유' },
];

export function SettingsModal(props: SettingsModalProps) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<TabKey>('category');

  // ESC 로 닫기
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    // 배경 스크롤 잠금
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open]);

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        title="설정"
        aria-label="설정"
        style={{
          display: 'inline-flex', alignItems: 'center', gap: 6,
          border: '1px solid #e5e7eb', background: '#fff', color: '#374151',
          borderRadius: 8, padding: '6px 12px', fontSize: 13, fontWeight: 600, cursor: 'pointer',
        }}
      >
        <span style={{ fontSize: 15, lineHeight: 1 }}>⚙</span>
        <span className="mb-hide-mobile">설정</span>
      </button>

      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: 'fixed', inset: 0, zIndex: 1000,
            background: 'rgba(15,23,42,0.45)',
            display: 'flex', alignItems: 'flex-start', justifyContent: 'center',
            padding: '5vh 16px',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff', borderRadius: 14, width: 'min(720px, 100%)',
              maxHeight: '90vh', display: 'flex', flexDirection: 'column',
              boxShadow: '0 20px 60px rgba(0,0,0,0.3)', overflow: 'hidden',
            }}
          >
            {/* 헤더 */}
            <div style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '16px 20px', borderBottom: '1px solid #eef0f2',
            }}>
              <h2 style={{ margin: 0, fontSize: 16, fontWeight: 800, color: '#111827' }}>설정</h2>
              <button
                onClick={() => setOpen(false)}
                aria-label="닫기"
                style={{
                  border: 'none', background: 'transparent', fontSize: 22, lineHeight: 1,
                  color: '#9ca3af', cursor: 'pointer', padding: 4,
                }}
              >
                ×
              </button>
            </div>

            {/* 탭 */}
            <div style={{ display: 'flex', gap: 4, padding: '10px 16px 0', borderBottom: '1px solid #eef0f2', flexWrap: 'wrap' }}>
              {TABS.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  style={{
                    border: 'none', background: 'transparent', cursor: 'pointer',
                    padding: '8px 12px', fontSize: 13, fontWeight: tab === t.key ? 700 : 500,
                    color: tab === t.key ? '#111827' : '#9ca3af',
                    borderBottom: tab === t.key ? '2px solid #111827' : '2px solid transparent',
                    marginBottom: -1,
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* 본문 */}
            <div style={{ padding: '18px 20px', overflowY: 'auto' }}>
              <p style={{ margin: '0 0 14px', fontSize: 12, color: '#9ca3af' }}>
                {TABS.find((t) => t.key === tab)?.hint}
              </p>

              {tab === 'category' && (
                <CategoriesManager userId={props.userId} ledgerId={props.ledgerId} />
              )}
              {tab === 'rules' && <RuleSettings ledgerId={props.ledgerId} rules={props.rules} />}
              {tab === 'anchor' && <AnchorSettings ledgerId={props.ledgerId} anchorDay={props.anchorDay} />}
              {tab === 'bank' && (
                <BankCategorySettings ledgerId={props.ledgerId} defaults={props.bankDefaults} />
              )}
              {tab === 'internal' && (
                <InternalTransferSetting
                  ledgerId={props.ledgerId}
                  enabled={props.autoInternalTransfer}
                  canEdit={props.canEdit}
                />
              )}
              {tab === 'shared' && (
                <SharedAccessSection myUserId={props.userId} />
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
