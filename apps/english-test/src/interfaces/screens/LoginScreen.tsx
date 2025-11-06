import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import Colors from '@shared/constants/Colors';
import { AuthButton, ErrorToast, GoogleSignInButton } from '@interfaces/components';
import { useAuthStore } from '@application/store';
import { authService } from '@application/services/Auth/authService';
import { useGoogleOAuth } from '@packages/lib/auth';
import type { GoogleAuthResult } from '@packages/lib/auth';

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'Google OAuth 클라이언트 ID가 설정되지 않았습니다.',
  request_unavailable: 'Google 로그인 요청을 초기화하지 못했습니다.',
  refresh_failed: '저장된 인증 정보를 갱신하지 못했습니다. 다시 로그인해주세요.',
  prompt_failed: '로그인 창을 완료하지 못했습니다. 다시 시도해주세요.',
  user_info_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
};

export const LoginScreen: React.FC = () => {
  const [loading, setLoading] = useState<string | null>(null);
  const [generalError, setGeneralError] = useState<string | null>(null);
  const signInUser = useAuthStore((state) => state.signIn);
  const authenticatedUser = useAuthStore((state) => state.user);

  const googleAuthConfig = useMemo(() => {
    const extraConfig = (Constants?.expoConfig?.extra as Record<string, any> | undefined)?.googleAuth;
    if (extraConfig) {
      return extraConfig;
    }

    return {
      expoClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_EXPO ?? null,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS ?? null,
      androidClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID ?? null,
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? null,
    };
  }, []);

  const {
    loading: googleLoading,
    error: googleError,
    isConfigured: googleConfigured,
    requestReady,
    signIn: googleSignIn,
    signInSilently: googleSignInSilently,
    resetError: resetGoogleError,
  } = useGoogleOAuth({
    config: googleAuthConfig,
    rememberedEmail: authenticatedUser?.email ?? null,
    storedRefreshToken: null,
  });

  const googleErrorMessage = useMemo(() => {
    if (!googleError) {
      return null;
    }
    return GOOGLE_ERROR_MESSAGES[googleError.code] ?? googleError.message;
  }, [googleError]);

  const supportedProviders = authService.getSupportedProviders();

  const handleSignIn = async (provider: 'apple' | 'anonymous') => {
    setLoading(provider);
    setGeneralError(null);

    try {
      if (provider === 'apple') {
        await authService.signInWithApple();
      } else {
        const user = await authService.signInAnonymously();
        await signInUser(user);
      }
    } catch (error) {
      console.error('Sign in error:', error);
      const errorMessage = error instanceof Error ? error.message : '로그인에 실패했습니다';
      setGeneralError(errorMessage);
    } finally {
      setLoading(null);
    }
  };

  const applyGoogleResult = useCallback(
    async (result: GoogleAuthResult | null) => {
      if (!result) {
        return false;
      }

      try {
        await signInUser({
          id: result.user.id,
          email: result.user.email ?? undefined,
          name: result.user.name ?? undefined,
          provider: 'google',
        });
        return true;
      } catch (storeError) {
        console.error('Failed to persist Google user:', storeError);
        setGeneralError('로그인 상태를 저장하는 중 문제가 발생했습니다.');
        return false;
      }
    },
    [signInUser]
  );

  useEffect(() => {
    if (!googleConfigured) {
      return;
    }

    let isActive = true;

    (async () => {
      try {
        const result = await googleSignInSilently();
        if (isActive) {
          await applyGoogleResult(result);
        }
      } catch (silentError) {
        console.warn('[LoginScreen] Silent Google login failed', silentError);
      }
    })();

    return () => {
      isActive = false;
    };
  }, [applyGoogleResult, googleConfigured, googleSignInSilently]);

  const handleGoogleSignIn = useCallback(async () => {
    resetGoogleError();
    setGeneralError(null);

    try {
      const result = await googleSignIn();
      await applyGoogleResult(result);
    } catch (error) {
      console.warn('[LoginScreen] Google login failed', error);
    }
  }, [applyGoogleResult, googleSignIn, resetGoogleError]);

  const handleToastHide = useCallback(() => {
    setGeneralError(null);
    resetGoogleError();
  }, [resetGoogleError]);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text style={styles.title}>영어 단어 학습</Text>
          <Text style={styles.subtitle}>
            매일 새로운 단어를 학습하고{'\n'}
            꾸준한 학습 습관을 만들어보세요
          </Text>
        </View>

        <View style={styles.authSection}>
          <GoogleSignInButton
            onPress={handleGoogleSignIn}
            loading={googleLoading}
            disabled={!googleConfigured || !requestReady || googleLoading || loading !== null}
          />
          
          {/* 다른 로그인 버튼들 */}
          {supportedProviders.map((provider) => (
            <AuthButton
              key={provider}
              provider={provider}
              onPress={() => handleSignIn(provider)}
              loading={loading === provider}
              disabled={loading !== null}
            />
          ))}
        </View>

        <View style={styles.footer}>
          <Text style={styles.footerText}>
            로그인하면 학습 진도와 출석 기록이 저장됩니다
          </Text>
        </View>
      </ScrollView>

      <ErrorToast
        visible={!!googleErrorMessage || !!generalError}
        message={generalError ?? googleErrorMessage ?? ''}
        type="error"
        onHide={handleToastHide}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  header: {
    alignItems: 'center',
    marginBottom: 48,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: Colors.light.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  subtitle: {
    fontSize: 16,
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
    lineHeight: 24,
  },
  authSection: {
    marginBottom: 32,
  },
  footer: {
    alignItems: 'center',
  },
  footerText: {
    fontSize: 12,
    color: Colors.light.tabIconDefault,
    textAlign: 'center',
    lineHeight: 18,
  },
});
