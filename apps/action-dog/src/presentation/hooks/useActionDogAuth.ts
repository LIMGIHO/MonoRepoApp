import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useGoogleOAuth } from '@packages/lib/auth';
import type { User as SupabaseUser } from '@supabase/supabase-js';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { ensureActionDogAnonymousUser } from '../../application/anonymousAuth';
import { ActionDogAuthUser, buildAnonymousNickname } from '../../application/auth';
import {
  ACTION_DOG_FORCE_ACCOUNT_PICKER_KEY,
  ACTION_DOG_LAST_LOGIN_EMAIL_KEY,
  ACTION_DOG_GOOGLE_REFRESH_TOKEN_KEY,
} from '../../application/storageKeys';
import { supabase } from '../../infrastructure/supabase/supabase';

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'Google OAuth 클라이언트 ID가 설정되지 않았습니다.',
  request_unavailable: 'Google 로그인 요청을 초기화하지 못했습니다.',
  refresh_failed: '저장된 인증 정보를 갱신하지 못했습니다. 다시 로그인해주세요.',
  prompt_failed: 'Google 로그인 흐름을 완료하지 못했습니다.',
  user_info_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
  unknown: 'Google 로그인 중 알 수 없는 오류가 발생했습니다.',
};

type GoogleAuthExtra = {
  googleAuth?: {
    expoClientId?: string;
    iosClientId?: string;
    androidClientId?: string;
    webClientId?: string;
  };
};

const mapSupabaseUser = (user: SupabaseUser): ActionDogAuthUser => ({
  id: user.id,
  email: user.email ?? undefined,
  name:
    user.is_anonymous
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
  const [rememberedEmail, setRememberedEmail] = useState<string | null>(null);
  const [storedRefreshToken, setStoredRefreshToken] = useState<string | null>(null);
  const [forceAccountPicker, setForceAccountPicker] = useState(false);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const googleAuthConfig = useMemo(() => {
    const extras = (Constants.expoConfig?.extra ?? {}) as GoogleAuthExtra;
    return (
      extras.googleAuth ?? {
        expoClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_EXPO ?? null,
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS ?? null,
        androidClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID ?? null,
        webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? null,
      }
    );
  }, []);

  const {
    loading: googleLoading,
    error: googleError,
    isConfigured,
    requestReady,
    signIn: googleSignIn,
    resetError,
  } = useGoogleOAuth({
    config: googleAuthConfig,
    rememberedEmail,
    storedRefreshToken,
    forcePromptSelectAccount: forceAccountPicker,
  });

  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      try {
        const [email, refreshToken, forcePicker, userResult] = await Promise.all([
          AsyncStorage.getItem(ACTION_DOG_LAST_LOGIN_EMAIL_KEY),
          AsyncStorage.getItem(ACTION_DOG_GOOGLE_REFRESH_TOKEN_KEY),
          AsyncStorage.getItem(ACTION_DOG_FORCE_ACCOUNT_PICKER_KEY),
          supabase.auth.getUser(),
        ]);

        if (!mounted) {
          return;
        }

        setRememberedEmail(email);
        setStoredRefreshToken(refreshToken);
        setForceAccountPicker(forcePicker === 'true');
        if (userResult.data.user) {
          setUser(mapSupabaseUser(userResult.data.user));
          return;
        }

        const anonymousUser = await ensureActionDogAnonymousUser(supabase.auth);
        if (mounted) {
          setUser(anonymousUser);
        }
      } catch {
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

  const login = useCallback(async () => {
    setGeneralError(null);
    resetError();
    setAuthBusy(true);

    try {
      const result = await googleSignIn();
      if (!result) {
        return false;
      }

      const idToken = result.tokens.idToken ?? null;
      if (!idToken) {
        setGeneralError('Google 로그인 토큰을 받지 못했습니다. 다시 시도해주세요.');
        return false;
      }

      await supabase.auth.signOut().catch(() => undefined);

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'google',
        token: idToken,
      });

      if (error || !data.user) {
        setGeneralError('Supabase 로그인에 실패했습니다. 잠시 후 다시 시도해주세요.');
        return false;
      }

      if (result.user.email) {
        await AsyncStorage.setItem(ACTION_DOG_LAST_LOGIN_EMAIL_KEY, result.user.email);
        setRememberedEmail(result.user.email);
      }
      await AsyncStorage.removeItem(ACTION_DOG_FORCE_ACCOUNT_PICKER_KEY);
      setForceAccountPicker(false);

      if (result.tokens.refreshToken) {
        await AsyncStorage.setItem(ACTION_DOG_GOOGLE_REFRESH_TOKEN_KEY, result.tokens.refreshToken);
        setStoredRefreshToken(result.tokens.refreshToken);
      }

      setUser(mapSupabaseUser(data.user));
      return true;
    } catch (error) {
      if (__DEV__) {
        console.warn('[useActionDogAuth] login failed', error);
      }
      setGeneralError('로그인 중 오류가 발생했습니다. 다시 시도해주세요.');
      return false;
    } finally {
      setAuthBusy(false);
    }
  }, [googleSignIn, resetError]);

  const logout = useCallback(async () => {
    setAuthBusy(true);
    setGeneralError(null);
    resetError();

    try {
      await supabase.auth.signOut();
      await Promise.all([
        AsyncStorage.removeItem(ACTION_DOG_LAST_LOGIN_EMAIL_KEY),
        AsyncStorage.removeItem(ACTION_DOG_GOOGLE_REFRESH_TOKEN_KEY),
        AsyncStorage.setItem(ACTION_DOG_FORCE_ACCOUNT_PICKER_KEY, 'true'),
      ]);
      const anonymousUser = await ensureActionDogAnonymousUser(supabase.auth);
      setRememberedEmail(null);
      setStoredRefreshToken(null);
      setForceAccountPicker(true);
      setUser(anonymousUser);
    } catch (error) {
      if (__DEV__) {
        console.warn('[useActionDogAuth] logout failed', error);
      }
      setGeneralError('로그아웃 처리 중 오류가 발생했습니다.');
    } finally {
      setAuthBusy(false);
    }
  }, [resetError]);

  const errorMessage = useMemo(() => {
    if (generalError) {
      return generalError;
    }

    if (!googleError) {
      return null;
    }

    return GOOGLE_ERROR_MESSAGES[googleError.code] ?? googleError.message;
  }, [generalError, googleError]);

  return {
    user,
    isInitializing,
    authLoading: googleLoading || authBusy,
    isConfigured,
    requestReady,
    errorMessage,
    login,
    logout,
  };
};
