'use client';

import { createSupabaseBrowser } from '@/lib/supabase/client';
import { useState } from 'react';

export default function LoginPage() {
  const [loading, setLoading] = useState(false);
  const [err, setErr] = useState<string | null>(null);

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
    <main
      style={{
        display: 'grid',
        placeItems: 'center',
        minHeight: '100vh',
        padding: 24,
      }}
    >
      <div
        style={{
          display: 'grid',
          gap: 24,
          width: '100%',
          maxWidth: 360,
          padding: 32,
          background: '#fff',
          borderRadius: 12,
          boxShadow: '0 2px 16px rgba(0,0,0,0.06)',
        }}
      >
        <div>
          <h1 style={{ margin: 0, fontSize: 28 }}>MoneyBook</h1>
          <p style={{ margin: '8px 0 0', color: '#666' }}>가계부</p>
        </div>

        <button
          onClick={handleGoogle}
          disabled={loading}
          style={{
            padding: '12px 16px',
            border: '1px solid #ddd',
            borderRadius: 8,
            background: '#fff',
            fontSize: 16,
          }}
        >
          {loading ? '이동 중…' : 'Google로 로그인'}
        </button>

        {err && <p style={{ color: '#c00', margin: 0 }}>{err}</p>}
      </div>
    </main>
  );
}
