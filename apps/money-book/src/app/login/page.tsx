'use client';

import Image from 'next/image';
import { createSupabaseBrowser } from '@/lib/supabase/client';
import { useEffect, useState } from 'react';
import { UserscriptInstall } from '../components/userscript-install';

// 인앱 브라우저(웹뷰) 감지 — 구글 OAuth는 이런 환경에서 disallowed_useragent(403)로 차단됨.
// 카카오톡/인스타/페북/라인/네이버/밴드/에타 등 + 안드로이드 웹뷰(; wv).
const IN_APP_UA =
  /KAKAOTALK|Instagram|FBAN|FBAV|FB_IAB|Line\/|NAVER\(inapp|Daum|DaumApps|; wv\)|Snapchat|Twitter|Threads|Band|everytimeApp/i;

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // 인앱 브라우저 여부 (마운트 후 클라이언트에서만 판정)
  const [inApp, setInApp] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setInApp(IN_APP_UA.test(navigator.userAgent || ''));
  }, []);

  const copyUrl = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErr('주소 복사에 실패했어요. 상단 주소창을 길게 눌러 복사해주세요.');
    }
  };

  const handleGoogle = async () => {
    setLoading(true);
    setErr(null);
    const supabase = createSupabaseBrowser();
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/auth/callback`,
      },
    });
    if (error) {
      setErr(error.message);
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      {/* ── 좌측: 소개 ── */}
      <section className="login-intro">
        {/* 로고 + 타이틀 */}
        <div className="login-fade-in delay-1" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <Image
            src="/mascot.png"
            alt=""
            width={56}
            height={56}
            priority
            style={{ borderRadius: 14, boxShadow: '0 4px 14px rgba(10, 125, 60, 0.18)' }}
          />
          <div>
            <h1 style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              color: '#0f172a',
            }}>
              MoneyBook
            </h1>
            <p style={{ margin: '2px 0 0', fontSize: 13, color: '#64748b' }}>
              은행 거래내역 자동 가계부
            </p>
          </div>
        </div>

        {/* 헤드 카피 */}
        <div className="login-fade-in delay-2">
          <h2 style={{
            margin: 0,
            fontSize: 'clamp(28px, 4.5vw, 40px)',
            fontWeight: 700,
            lineHeight: 1.2,
            letterSpacing: '-0.02em',
            color: '#0f172a',
            textWrap: 'balance' as const,
          }}>
            은행 비밀번호는<br />
            <span style={{ color: '#0a7d3c' }}>직접 본인만</span> 입력합니다.
          </h2>
          <p style={{
            margin: '14px 0 0',
            fontSize: 15,
            lineHeight: 1.6,
            color: '#475569',
            maxWidth: 480,
          }}>
            우리은행·신한은행·네이버페이의 거래내역을 자동으로 모아 카테고리별로 분석해주는 가계부입니다.
            인증정보는 본인의 브라우저에서만 처리되고 서버에 저장되지 않습니다.
          </p>
        </div>

        {/* 3가지 강점 */}
        <div
          className="login-fade-in delay-3"
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr',
            gap: 10,
            marginTop: 4,
          }}
        >
          <FeatureRow
            icon="🔒"
            head="비밀번호는 우리가 받지 않음"
            body="은행 사이트는 본인의 브라우저에서 직접 열립니다."
          />
          <FeatureRow
            icon="⚡"
            head="한 번 클릭 자동 수집"
            body="유저스크립트가 거래내역만 긁어와 동기화합니다."
          />
          <FeatureRow
            icon="📊"
            head="키워드 기반 자동 분류"
            body="월별 추이·카테고리별 지출이 자동으로 정리됩니다."
          />
        </div>

        {/* 사용법 3단계 (모바일에서는 숨김 — 수집 도구는 PC 전용) */}
        <div className="login-fade-in delay-4 mb-hide-mobile" style={{ marginTop: 4 }}>
          <h3 style={{
            margin: '0 0 12px',
            fontSize: 12,
            fontWeight: 700,
            color: '#94a3b8',
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
          }}>
            시작하는 방법
          </h3>
          <ol style={{
            margin: 0,
            padding: 0,
            listStyle: 'none',
            display: 'grid',
            gap: 8,
          }}>
            <Step n={1} title="수집 도구 설치" desc="Tampermonkey + 수집 스크립트 (아래에서 바로 설치)" />
            <Step n={2} title="MoneyBook에서 수집 클릭" desc="새 탭으로 은행 사이트가 열림 → 본인이 로그인" />
            <Step n={3} title="대시보드에서 분석" desc="월별·카테고리별 그래프 자동 생성" />
          </ol>
        </div>

        {/* 수집 도구 설치 카드 (모바일에서는 숨김 — 수집 도구는 PC 전용) */}
        <div className="login-fade-in delay-4 mb-hide-mobile" style={{ marginTop: 4 }}>
          <UserscriptInstall />
        </div>
      </section>

      {/* ── 우측: 로그인 카드 ── */}
      <aside className="login-aside login-fade-in delay-2">
        <div style={{
          width: 'min(100%, 360px)',
          padding: '28px 28px 24px',
          background: '#fff',
          borderRadius: 16,
          border: '1px solid #e2e8f0',
          boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04), 0 12px 32px rgba(15, 23, 42, 0.06)',
        }}>
          <p style={{
            margin: '0 0 4px',
            fontSize: 12,
            fontWeight: 700,
            color: '#0a7d3c',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
          }}>
            시작하기
          </p>
          <h2 style={{
            margin: '0 0 18px',
            fontSize: 20,
            fontWeight: 700,
            color: '#0f172a',
            letterSpacing: '-0.01em',
          }}>
            계정으로 들어가기
          </h2>

          {inApp && (
            <div style={{
              margin: '0 0 16px',
              padding: '12px 14px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              borderRadius: 12,
            }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: '#92400e' }}>
                ⚠️ 외부 브라우저로 열어주세요
              </p>
              <p style={{ margin: '6px 0 0', fontSize: 12.5, lineHeight: 1.6, color: '#78350f' }}>
                카카오톡·인스타 등 <strong>앱 내장 브라우저</strong>에서는 구글 보안 정책상
                로그인이 차단됩니다(403 disallowed_useragent).
                우측 상단 <strong>⋮ 메뉴 → “다른 브라우저로 열기”</strong>를 선택하거나,
                아래 버튼으로 주소를 복사해 <strong>Chrome·Safari·삼성인터넷</strong>에 붙여넣어 주세요.
              </p>
              <button
                onClick={copyUrl}
                style={{
                  marginTop: 10,
                  width: '100%',
                  padding: '9px 12px',
                  border: '1px solid #f59e0b',
                  borderRadius: 9,
                  background: copied ? '#16a34a' : '#f59e0b',
                  color: '#fff',
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {copied ? '✓ 주소가 복사됐어요' : '🔗 로그인 주소 복사'}
              </button>
            </div>
          )}

          <button
            onClick={handleGoogle}
            disabled={loading}
            style={{
              width: '100%',
              padding: '15px 18px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 10,
              border: '1px solid #d1d5db',
              borderRadius: 12,
              background: loading ? '#f3f4f6' : '#fff',
              color: '#1f2937',
              fontSize: 16,
              fontWeight: 700,
              cursor: loading ? 'wait' : 'pointer',
              boxShadow: '0 1px 2px rgba(15,23,42,0.06)',
              transition: 'background 0.15s, box-shadow 0.15s, border-color 0.15s',
            }}
            onMouseEnter={(e) => {
              if (loading) return;
              e.currentTarget.style.background = '#f9fafb';
              e.currentTarget.style.borderColor = '#9ca3af';
              e.currentTarget.style.boxShadow = '0 4px 12px rgba(15,23,42,0.10)';
            }}
            onMouseLeave={(e) => {
              if (loading) return;
              e.currentTarget.style.background = '#fff';
              e.currentTarget.style.borderColor = '#d1d5db';
              e.currentTarget.style.boxShadow = '0 1px 2px rgba(15,23,42,0.06)';
            }}
          >
            <GoogleG />
            {loading ? '이동 중…' : 'Google로 계속'}
          </button>

          {err && (
            <p style={{
              margin: '12px 0 0',
              padding: '8px 10px',
              fontSize: 12,
              color: '#b91c1c',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              borderRadius: 8,
            }}>
              {err}
            </p>
          )}

          <p style={{
            margin: '18px 0 0',
            fontSize: 12,
            color: '#94a3b8',
            lineHeight: 1.5,
          }}>
            로그인 외 다른 정보를 수집하지 않습니다.
            은행 인증정보는 어디에도 저장되지 않습니다.
          </p>
        </div>
      </aside>
    </main>
  );
}

// ── 작은 컴포넌트들 ────────────────────────────────────────

function FeatureRow({ icon, head, body }: { icon: string; head: string; body: string }) {
  return (
    <div style={{
      display: 'flex',
      gap: 12,
      padding: '10px 12px',
      background: 'rgba(255,255,255,0.7)',
      border: '1px solid rgba(226, 232, 240, 0.8)',
      borderRadius: 10,
      backdropFilter: 'blur(2px)',
    }}>
      <span aria-hidden style={{
        width: 28,
        height: 28,
        display: 'grid',
        placeItems: 'center',
        fontSize: 16,
        background: '#f0fdf4',
        borderRadius: 8,
        flexShrink: 0,
      }}>
        {icon}
      </span>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13, fontWeight: 600, color: '#0f172a' }}>{head}</p>
        <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b', lineHeight: 1.5 }}>{body}</p>
      </div>
    </div>
  );
}

function Step({ n, title, desc }: { n: number; title: string; desc: string }) {
  return (
    <li style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
      <span style={{
        width: 22,
        height: 22,
        display: 'grid',
        placeItems: 'center',
        fontSize: 11,
        fontWeight: 700,
        color: '#0a7d3c',
        background: '#dcfce7',
        borderRadius: 999,
        flexShrink: 0,
        marginTop: 1,
      }}>
        {n}
      </span>
      <div style={{ minWidth: 0 }}>
        <p style={{ margin: 0, fontSize: 13.5, fontWeight: 600, color: '#0f172a' }}>{title}</p>
        <p style={{ margin: '1px 0 0', fontSize: 12, color: '#64748b' }}>{desc}</p>
      </div>
    </li>
  );
}

function GoogleG() {
  return (
    <svg width="20" height="20" viewBox="0 0 18 18" aria-hidden>
      <path d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615z" fill="#4285F4" />
      <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853" />
      <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05" />
      <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58z" fill="#EA4335" />
    </svg>
  );
}
