import { describe, expect, it, vi } from 'vitest';

import { ensureActionDogAnonymousUser } from '../src/application/anonymousAuth';

describe('action-dog anonymous auth', () => {
  it('Supabase 세션 사용자가 없으면 익명 사용자를 생성한다', async () => {
    const signInAnonymously = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: '550e8400-e29b-41d4-a716-446655440000',
          is_anonymous: true,
        },
      },
      error: null,
    });
    const authClient = {
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      signInAnonymously,
    };

    const user = await ensureActionDogAnonymousUser(authClient);

    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(user).toEqual({
      id: '550e8400-e29b-41d4-a716-446655440000',
      name: '익명 플레이어 0000',
      avatar: null,
      provider: 'anonymous',
    });
  });

  it('Supabase가 세션 없음 에러를 반환해도 익명 사용자를 생성한다', async () => {
    const signInAnonymously = vi.fn().mockResolvedValue({
      data: {
        user: {
          id: '550e8400-e29b-41d4-a716-446655441234',
          is_anonymous: true,
        },
      },
      error: null,
    });
    const authClient = {
      getUser: vi.fn().mockResolvedValue({
        data: { user: null },
        error: Object.assign(new Error('Auth session missing!'), { name: 'AuthSessionMissingError' }),
      }),
      signInAnonymously,
    };

    const user = await ensureActionDogAnonymousUser(authClient);

    expect(signInAnonymously).toHaveBeenCalledTimes(1);
    expect(user).toEqual({
      id: '550e8400-e29b-41d4-a716-446655441234',
      name: '익명 플레이어 1234',
      avatar: null,
      provider: 'anonymous',
    });
  });
});
