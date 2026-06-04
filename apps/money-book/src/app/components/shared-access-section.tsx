'use client';

import { useState, useEffect, useCallback } from 'react';
import { createSupabaseBrowser } from '@/lib/supabase/client';

interface Viewer {
  accessId: string;
  userId: string;
  email: string;
}

export function SharedAccessSection({ myUserId }: { myUserId: string }) {
  const [viewers, setViewers] = useState<Viewer[]>([]);
  const [inviteEmail, setInviteEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const supabase = createSupabaseBrowser();

    // 내가 공유한 사람 목록 (viewer)
    const { data: rows } = await supabase
      .from('shared_access')
      .select('id, viewer_id')
      .eq('owner_id', myUserId)
      .eq('status', 'accepted');

    const ids = (rows ?? []).map((r) => r.viewer_id as string);
    let emailMap: Record<string, string> = {};
    if (ids.length > 0) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, email')
        .in('id', ids);
      emailMap = Object.fromEntries(
        (profiles ?? []).map((p) => [p.id as string, p.email as string]),
      );
    }

    setViewers(
      (rows ?? []).map((r) => ({
        accessId: r.id as string,
        userId: r.viewer_id as string,
        email: emailMap[r.viewer_id as string] ?? (r.viewer_id as string),
      })),
    );
    setLoading(false);
  }, [myUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  const add = async () => {
    const email = inviteEmail.trim().toLowerCase();
    if (!email) return;
    setBusy(true);
    setMsg(null);

    const supabase = createSupabaseBrowser();

    // 이메일로 프로필 조회
    const { data: profile } = await supabase
      .from('profiles')
      .select('id')
      .eq('email', email)
      .maybeSingle();

    if (!profile) {
      setMsg({
        ok: false,
        text: '가입된 계정이 없습니다. 해당 이메일로 먼저 로그인이 필요합니다.',
      });
      setBusy(false);
      return;
    }

    const { error } = await supabase
      .from('shared_access')
      .upsert(
        { owner_id: myUserId, viewer_id: profile.id, status: 'accepted' },
        { onConflict: 'owner_id,viewer_id' },
      );

    if (error) {
      setMsg({ ok: false, text: error.message });
    } else {
      setMsg({ ok: true, text: `${email} 등록 완료` });
      setInviteEmail('');
      await load();
    }
    setBusy(false);
  };

  const remove = async (accessId: string, email: string) => {
    if (!confirm(`${email}의 접근을 제거할까요?`)) return;
    const supabase = createSupabaseBrowser();
    await supabase.from('shared_access').delete().eq('id', accessId);
    await load();
  };

  if (loading) return null;

  return (
    <div
      style={{
        background: '#fff',
        border: '1px solid #e5e7eb',
        borderRadius: 12,
        padding: '16px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <span style={{ fontSize: 13, fontWeight: 600, color: '#374151' }}>
        같이 보기 관리
      </span>

      {/* 현재 공유 중인 계정 목록 */}
      {viewers.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {viewers.map((v) => (
            <div
              key={v.accessId}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 10px',
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                borderRadius: 8,
              }}
            >
              <span style={{ fontSize: 13, color: '#15803d', flex: 1 }}>
                {v.email}
              </span>
              <button
                onClick={() => void remove(v.accessId, v.email)}
                style={{
                  padding: '2px 8px',
                  fontSize: 11,
                  border: '1px solid #fca5a5',
                  borderRadius: 6,
                  background: '#fff',
                  color: '#dc2626',
                  cursor: 'pointer',
                }}
              >
                제거
              </button>
            </div>
          ))}
        </div>
      )}

      {viewers.length === 0 && (
        <p style={{ fontSize: 12, color: '#9ca3af', margin: 0 }}>
          등록된 계정이 없습니다. 이메일을 추가하면 해당 계정에서 내 데이터를 같이 볼 수 있습니다.
        </p>
      )}

      {/* 이메일 추가 */}
      <div style={{ display: 'flex', gap: 8 }}>
        <input
          type="email"
          value={inviteEmail}
          onChange={(e) => setInviteEmail(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()}
          placeholder="공유할 이메일 주소"
          style={{
            flex: 1,
            padding: '7px 10px',
            border: '1px solid #d1d5db',
            borderRadius: 8,
            fontSize: 13,
            background: '#f9fafb',
            color: '#111827',
          }}
        />
        <button
          onClick={() => void add()}
          disabled={busy || !inviteEmail.trim()}
          style={{
            padding: '7px 14px',
            fontSize: 13,
            fontWeight: 600,
            background: '#0f172a',
            color: '#fff',
            border: 'none',
            borderRadius: 8,
            cursor: busy || !inviteEmail.trim() ? 'not-allowed' : 'pointer',
            opacity: busy || !inviteEmail.trim() ? 0.5 : 1,
            whiteSpace: 'nowrap',
          }}
        >
          추가
        </button>
      </div>

      {msg && (
        <span style={{ fontSize: 12, color: msg.ok ? '#16a34a' : '#dc2626' }}>
          {msg.text}
        </span>
      )}
    </div>
  );
}
