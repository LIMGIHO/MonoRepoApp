import type { User as SupabaseUser } from '@supabase/supabase-js';
import { useCallback, useEffect, useState } from 'react';

import { ensureActionDogAnonymousUser } from '../../application/anonymousAuth';
import { ActionDogAuthUser, buildAnonymousNickname } from '../../application/auth';
import { supabase } from '../../infrastructure/supabase/supabase';

// 웹 빌드 전용 인증. Metro가 web 플랫폼에서 `../hooks/useActionDogAuth`를 이 파일로 해석한다.
//
// 네이티브와 다른 점은 Google 로그인을 아예 제공하지 않는다는 것 하나다.
// 이유는 두 가지다.
//   1) 웹 빌드의 목적이 "링크를 누르면 설치도 로그인도 없이 바로 한 판"이므로
//      로그인은 이 경로에서 오히려 이탈 지점이 된다.
//   2) @packages/lib/auth의 useGoogleOAuth는 웹에서 webClientId가 비어 있으면
//      훅 단계에서 그대로 throw해 앱 전체가 흰 화면이 된다(빌드는 통과하므로
//      런타임에서만 드러난다).
//
// Supabase 익명 로그인은 웹에서도 동작하므로 그대로 쓴다. 덕분에 웹 플레이어도
// 랭킹에 점수를 올릴 수 있고, 네이티브와 같은 익명 닉네임 규칙을 공유한다.
//
// 반환 형태는 네이티브 구현과 동일해야 App.tsx가 플랫폼 분기 없이 돌아간다.

const mapSupabaseUser = (user: SupabaseUser): ActionDogAuthUser => ({
  id: user.id,
  email: user.email ?? undefined,
  name: user.is_anonymous
    ? buildAnonymousNickname(user.id)
    : typeof user.user_metadata?.name === 'string'
      ? user.user_metadata.name
      : typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : undefined,
  avatar:
    typeof user.user_metadata?.avatar_url === 'string'
      ? user.user_metadata.avatar_url
      : typeof user.user_metadata?.picture === 'string'
        ? user.user_metadata.picture
        : null,
  provider: user.is_anonymous ? 'anonymous' : 'google',
});

export const useActionDogAuth = () => {
  const [user, setUser] = useState<ActionDogAuthUser | null>(null);
  const [isInitializing, setIsInitializing] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      try {
        const userResult = await supabase.auth.getUser();
        if (!mounted) {
          return;
        }

        if (userResult.data.user) {
          setUser(mapSupabaseUser(userResult.data.user));
          return;
        }

        const anonymousUser = await ensureActionDogAnonymousUser(supabase.auth);
        if (mounted) {
          setUser(anonymousUser);
        }
      } catch {
        // 익명 로그인이 실패해도 게임 자체는 막지 않는다. 랭킹 등록만 되지 않는다.
        if (mounted) {
          setUser(null);
        }
      } finally {
        if (mounted) {
          setIsInitializing(false);
        }
      }
    };

    initialize().catch(() => {
      if (mounted) {
        setIsInitializing(false);
      }
    });

    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ? mapSupabaseUser(session.user) : null);
    });

    return () => {
      mounted = false;
      data.subscription.unsubscribe();
    };
  }, []);

  // 웹에는 로그인 진입점을 노출하지 않는다. 시작 화면은 isConfigured=false를 보고
  // 로그인 버튼을 숨긴다. 그래도 호출됐다면 사용자에게 이유를 알려준다.
  const login = useCallback(async () => {
    setErrorMessage('웹에서는 Google 로그인을 지원하지 않습니다. 앱에서 이용해주세요.');
    return false;
  }, []);

  const logout = useCallback(async () => {
    setErrorMessage(null);
  }, []);

  return {
    user,
    isInitializing,
    authLoading: false,
    isConfigured: false,
    requestReady: false,
    errorMessage,
    login,
    logout,
  };
};
