import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import { useGoogleOAuth } from '@packages/lib/auth';

import { useAuthContext } from '../../application/contexts/AuthContext';

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'Google OAuth 클라이언트 ID가 설정되지 않았습니다.',
  request_unavailable: 'Google 로그인 요청을 초기화하지 못했습니다.',
  refresh_failed: '저장된 인증 정보를 갱신하지 못했습니다. 다시 로그인해주세요.',
  prompt_failed: '로그인 흐름을 완료하지 못했습니다. 다시 시도해주세요.',
  user_info_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
};

export const LoginScreen: React.FC = () => {
  const { signIn } = useAuthContext();
  const [generalError, setGeneralError] = useState<string | null>(null);

  const googleAuthConfig = useMemo(() => {
    const extras = (Constants?.expoConfig?.extra as Record<string, unknown> | undefined)?.['googleAuth'] as
      | Record<string, string | null | undefined>
      | undefined;

    return (
      extras ?? {
        expoClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_EXPO ?? null,
        iosClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS ?? null,
        androidClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID ?? null,
        webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? null,
      }
    );
  }, []);

  const { projectFullNameForProxy, expoProxyRedirectUri } = useMemo(() => {
    const owner = Constants?.expoConfig?.owner;
    const slug = Constants?.expoConfig?.slug;
    if (owner && slug) {
      const fullName = `@${owner}/${slug}`;
      return {
        projectFullNameForProxy: fullName,
        expoProxyRedirectUri: `https://auth.expo.io/${fullName}/oauthredirect`,
      };
    }
    return { projectFullNameForProxy: undefined, expoProxyRedirectUri: undefined };
  }, []);

  const { loading, error, isConfigured, requestReady, signIn: googleSignIn, signInSilently, resetError } =
    useGoogleOAuth({
      config: googleAuthConfig,
      rememberedEmail: null,
      storedRefreshToken: null,
      projectFullNameForProxy,
      customRedirectUri: expoProxyRedirectUri,
    });

  const googleErrorMessage = useMemo(() => {
    if (!error) {
      return null;
    }
    return GOOGLE_ERROR_MESSAGES[error.code] ?? error.message;
  }, [error]);

  useEffect(() => {
    let active = true;

    if (!isConfigured) {
      return () => {
        active = false;
      };
    }

    (async () => {
      try {
        const result = await signInSilently();
        if (!active || !result) {
          return;
        }
        signIn({
          id: result.user.id,
          email: result.user.email,
          name: result.user.name,
          avatar: result.user.avatar,
          provider: 'google',
        });
      } catch (silentError) {
        console.warn('[LoginScreen] Silent Google login failed', silentError);
      }
    })();

    return () => {
      active = false;
    };
  }, [isConfigured, signIn, signInSilently]);

  useEffect(() => {
    if (googleErrorMessage || generalError) {
      const message = googleErrorMessage ?? generalError;
      if (message) {
        Alert.alert('로그인 오류', message, [
          {
            text: '확인',
            onPress: () => {
              setGeneralError(null);
              resetError();
            },
          },
        ]);
      }
    }
  }, [generalError, googleErrorMessage, resetError]);

  const handleGoogleSignIn = useCallback(async () => {
    setGeneralError(null);
    resetError();

    try {
      const result = await googleSignIn();
      if (!result) {
        return;
      }
      signIn({
        id: result.user.id,
        email: result.user.email,
        name: result.user.name,
        avatar: result.user.avatar,
        provider: 'google',
      });
    } catch (signInError) {
      console.warn('[LoginScreen] Google sign-in failed', signInError);
      const message = signInError instanceof Error ? signInError.message : '로그인에 실패했습니다.';
      setGeneralError(message);
    }
  }, [googleSignIn, resetError, signIn]);

  const handleGuestSignIn = useCallback(() => {
    signIn({
      id: `guest-${Date.now()}`,
      name: '게스트 사용자',
      provider: 'guest',
    });
  }, [signIn]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Daily Health</Text>
          <Text style={styles.subtitle}>
            맞춤 운동 프로그램과 기록을{'\n'}
            한 곳에서 관리하세요.
          </Text>
        </View>

        <View style={styles.illustration}>
          <Image source={require('../../../assets/icon.png')} style={styles.logo} />
        </View>

        <View style={styles.buttonSection}>
          <Pressable
            onPress={handleGoogleSignIn}
            style={({ pressed }) => [
              styles.googleButton,
              (!isConfigured || !requestReady || loading) && styles.googleButtonDisabled,
              pressed && !(loading || !isConfigured || !requestReady) ? styles.googleButtonPressed : null,
            ]}
            disabled={!isConfigured || !requestReady || loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Image
                  source={{
                    uri: 'https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg',
                  }}
                  style={styles.googleIcon}
                />
                <Text style={styles.googleButtonText}>Google 계정으로 로그인</Text>
              </>
            )}
          </Pressable>
          <Pressable
            onPress={handleGuestSignIn}
            style={({ pressed }) => [styles.guestButton, pressed ? styles.guestButtonPressed : null]}
          >
            <Text style={styles.guestButtonText}>게스트로 둘러보기</Text>
          </Pressable>
          <Text style={styles.helperText}>
            Google 로그인은 배포 환경에서 최종 테스트해주세요. 개발 중에는 게스트 모드로 기능을 확인할 수 있습니다.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#050607',
  },
  container: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'center',
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 32,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    marginTop: 12,
    fontSize: 16,
    lineHeight: 24,
    color: '#AEB4BF',
  },
  illustration: {
    alignItems: 'center',
    marginBottom: 40,
  },
  logo: {
    width: 120,
    height: 120,
    borderRadius: 24,
  },
  buttonSection: {
    gap: 12,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#3478F6',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 12,
  },
  googleButtonDisabled: {
    backgroundColor: '#1F2937',
  },
  googleButtonPressed: {
    opacity: 0.85,
  },
  googleIcon: {
    width: 20,
    height: 20,
  },
  googleButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  guestButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: '#1F2937',
  },
  guestButtonPressed: {
    opacity: 0.85,
  },
  guestButtonText: {
    color: '#E5E7EB',
    fontSize: 15,
    fontWeight: '500',
  },
  helperText: {
    textAlign: 'center',
    fontSize: 13,
    color: '#8C95A7',
  },
});
