import React, { useCallback, useEffect, useMemo } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import Constants from 'expo-constants';
import { useGoogleOAuth } from '@packages/lib/auth';
import type { GoogleAuthError, GoogleAuthResult } from '@packages/lib/auth';
import useAuth from '../hooks/useAuth';
import useAppContext from '../hooks/useAppContext';

const ERROR_MESSAGES: Partial<Record<GoogleAuthError['code'], string>> = {
  not_configured: 'Google OAuth 클라이언트 ID가 설정되지 않았습니다.',
  request_unavailable: 'Google 로그인 요청을 초기화하지 못했습니다.',
  refresh_failed: '저장된 인증 정보를 갱신하지 못했습니다. 다시 로그인해주세요.',
  prompt_failed: '로그인 창을 완료하지 못했습니다. 다시 시도해주세요.',
  user_info_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
  unknown: 'Google 로그인 중 알 수 없는 오류가 발생했습니다.',
};

const LoginScreen: React.FC = () => {
  const { login, refreshToken: storedRefreshToken, rememberedUser } = useAuth();
  const { services } = useAppContext();
  const analytics = services.analytics;

  const googleAuthConfig = useMemo(() => Constants?.expoConfig?.extra?.googleAuth ?? null, []);

  const { loading, error, isConfigured, requestReady, signIn, signInSilently, resetError } = useGoogleOAuth({
    config: googleAuthConfig,
    rememberedEmail: rememberedUser?.email ?? null,
    storedRefreshToken: storedRefreshToken ?? null,
    analytics,
  });

  const errorMessage = useMemo(() => {
    if (!error) {
      return null;
    }
    return ERROR_MESSAGES[error.code] ?? error.message;
  }, [error]);

  const errorDetails = useMemo(() => {
    if (!error?.cause) {
      return null;
    }
    if (typeof error.cause === 'string') {
      return error.cause;
    }
    try {
      return JSON.stringify(error.cause);
    } catch {
      return String(error.cause);
    }
  }, [error]);

  const applyResult = useCallback(
    (result: GoogleAuthResult | null) => {
      if (!result) {
        return false;
      }

      login({
        user: {
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          avatar: result.user.avatar,
        },
        accessToken: result.tokens.accessToken ?? null,
        refreshToken: result.tokens.refreshToken ?? null,
        accessTokenExpiresAt: result.tokens.accessTokenExpiresAt ?? undefined,
        isMock: false,
      });

      return true;
    },
    [login]
  );

  useEffect(() => {
    if (!isConfigured) {
      return;
    }

    let isActive = true;

    (async () => {
      try {
        const result = await signInSilently();
        if (isActive) {
          applyResult(result);
        }
      } catch (silentError) {
        console.warn('[LoginScreen] Silent Google login failed', silentError);
      }
    })();

    return () => {
      isActive = false;
    };
  }, [applyResult, isConfigured, signInSilently]);

  const handleLogin = useCallback(async () => {
    resetError();

    try {
      const result = await signIn();
      applyResult(result);
    } catch (signInError) {
      console.warn('[LoginScreen] Google login failed', signInError);
    }
  }, [applyResult, resetError, signIn]);

  const handleMockLogin = useCallback(() => {
    login({
      user: {
        id: 'local-user',
        email: 'local@picturediary.dev',
        name: '로컬 사용자',
        avatar: null,
      },
      accessToken: null,
      remember: false,
      isMock: true,
    });
    analytics?.track('auth_login_mock', {});
  }, [analytics, login]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>PictureDiary</Text>
      <Text style={styles.description}>사진으로 하루를 기록하려면 Google 계정으로 로그인하세요.</Text>

      {errorMessage ? <Text style={styles.errorText}>{errorMessage}</Text> : null}
      {errorDetails ? <Text style={styles.errorDetail}>{errorDetails}</Text> : null}

      <TouchableOpacity
        style={[styles.button, !isConfigured && styles.buttonDisabled]}
        onPress={handleLogin}
        disabled={!isConfigured || !requestReady || loading}
      >
        {loading ? <ActivityIndicator color="#ffffff" /> : <Text style={styles.buttonText}>Google로 계속</Text>}
      </TouchableOpacity>

      {!isConfigured ? (
        <View style={styles.instructions}>
          <Text style={styles.instructionsTitle}>Google OAuth 설정 필요</Text>
          <Text style={styles.instructionsText}>
            app/app.json 파일의 extra.googleAuth에 클라이언트 ID를 입력한 후 다시 시도하세요.
          </Text>
        </View>
      ) : null}

      <TouchableOpacity style={[styles.button, styles.secondaryButton]} onPress={handleMockLogin}>
        <Text style={[styles.buttonText, styles.secondaryButtonText]}>테스트 모드로 체험</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  title: {
    fontSize: 36,
    fontWeight: '700',
    color: '#f9fafb',
    marginBottom: 16,
  },
  description: {
    fontSize: 16,
    color: '#e5e7eb',
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  button: {
    width: '100%',
    maxWidth: 320,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    marginBottom: 16,
  },
  buttonDisabled: {
    backgroundColor: '#1d4ed8',
    opacity: 0.6,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: '#ffffff',
  },
  secondaryButtonText: {
    color: '#ffffff',
  },
  errorText: {
    color: '#f87171',
    marginBottom: 16,
  },
  errorDetail: {
    color: '#fca5a5',
    marginBottom: 16,
    fontSize: 12,
    textAlign: 'center',
  },
  instructions: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    padding: 16,
    borderRadius: 12,
    marginBottom: 24,
  },
  instructionsTitle: {
    color: '#f9fafb',
    fontWeight: '600',
    marginBottom: 8,
  },
  instructionsText: {
    color: '#d1d5db',
    fontSize: 14,
    lineHeight: 20,
  },
});

export default LoginScreen;
