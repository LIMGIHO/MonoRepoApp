import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useGoogleOAuth } from '@packages/lib/auth';
import { firebase } from '@packages/lib';
import { supabase } from '../../infrastructure/supabase/supabase';

import { useAuthContext } from '../../application/contexts/AuthContext';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { SupabaseProfileService } from '../../application/services/supabaseProfileService';
import { useProfileContext } from '../../application/contexts/ProfileContext';

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'Google OAuth 클라이언트 ID가 설정되지 않았습니다.',
  request_unavailable: 'Google 로그인 요청을 초기화하지 못했습니다.',
  refresh_failed: '저장된 인증 정보를 갱신하지 못했습니다. 다시 로그인해주세요.',
  prompt_failed: '로그인 흐름을 완료하지 못했습니다. 다시 시도해주세요.',
  user_info_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
};

export const LoginScreen: React.FC = () => {
  const { signIn } = useAuthContext();
  const { updateProfile } = useProfileContext();
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [browserReady, setBrowserReady] = useState(true);
  const [uiLocked, setUiLocked] = useState(false);

  // Android 에뮬레이터에서 첫 로그인 실패 방지
  useEffect(() => {
    if (Platform.OS === 'android') {
      // 백그라운드에서만 브라우저를 예열하고, 버튼은 즉시 활성화
      WebBrowser.coolDownAsync().then(() => {
        WebBrowser.warmUpAsync().catch(() => null);
      }).catch(() => null);
    }
  }, []);
  const heroImages = useMemo(
    () => [
      require('../../../assets/main.png'),
      require('../../../assets/main2.png'),
      require('../../../assets/main3.png'),
      require('../../../assets/main4.png'),
      require('../../../assets/main55.png'),
      require('../../../assets/main6.png'),
      require('../../../assets/main7.png'),
      require('../../../assets/main8.png'),
    ],
    []
  );
  const [heroIndex, setHeroIndex] = useState(0);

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


  const { loading, error, isConfigured, requestReady, signIn: googleSignIn, signInSilently, resetError } =
    useGoogleOAuth({
      config: googleAuthConfig,
      rememberedEmail: null,
      storedRefreshToken: null,
    });

  const googleErrorMessage = useMemo(() => {
    if (!error) {
      return null;
    }
    const msg = GOOGLE_ERROR_MESSAGES[error.code] ?? error.message;
    if (error.code === 'prompt_failed' && error.cause) {
      return `${msg}\n(Debug: ${JSON.stringify(error.cause)})`;
    }
    return msg;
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
    setUiLocked(true);

    try {
      const result = await googleSignIn();
      if (!result) {
        setUiLocked(false);
        return;
      }

      // Firebase Auth에 Google Credential로 로그인
      let firebaseUid = result.user.id; // fallback to Google ID
      let supabaseUid: string | null = null;
      const idToken = result.tokens.idToken ?? null;
      const savedNickname = await AppStorage.getPreference('nickname');
      const defaultNickname = savedNickname ?? result.user.name ?? null;
      let resolvedNickname = defaultNickname;
      let resolvedPremiumFlag = false;
      let resolvedPremiumUntil: string | null = null;
      let resolvedBodyMetrics: {
        heightCm?: number | null;
        weightKg?: number | null;
        bodyFatPercent?: number | null;
        restingHeartRate?: number | null;
      } | null = null;

      if (result.tokens.idToken || result.tokens.accessToken) {
        try {
          const credential = firebase.GoogleAuthProvider.credential(
            result.tokens.idToken ?? null,
            result.tokens.accessToken ?? undefined
          );
          const firebaseUser = await firebase.firebaseSignInWithCredential(credential);
          firebaseUid = firebaseUser.user.uid;
        } catch (firebaseError: any) {
          console.warn('[LoginScreen] Firebase sign-in failed, using Google ID', firebaseError);
          Alert.alert('Firebase 로그인 실패', firebaseError.message);
        }
      }

      // Supabase 세션 생성 (RLS 통과용)
      if (idToken) {
        try {
          const { data, error } = await supabase.auth.signInWithIdToken({
            provider: 'google',
            token: idToken,
          });
          if (error) {
            console.warn('[LoginScreen] Supabase sign-in failed', error);
          } else {
            supabaseUid = data.user?.id ?? null;
            await AppStorage.setPreference('google_id_token', idToken);
            // Load existing profile; 없으면 로컬만 사용
            if (supabaseUid) {
              try {
                const snapshot = await SupabaseProfileService.fetchProfile();
                const profile = snapshot.profile;
                // 프리미엄이 확실할 때만 Supabase 프로필을 반영
                const premiumUntilMillis = profile?.premium_until
                  ? new Date(profile.premium_until).getTime()
                  : 0;
                const isPremiumFromSupabase =
                  Boolean(profile?.is_premium) && premiumUntilMillis > Date.now();

                if (isPremiumFromSupabase) {
                  resolvedPremiumFlag = true;
                  resolvedPremiumUntil = profile?.premium_until ?? null;
                  await AppStorage.setPreference('is_premium', 'true');
                  await AppStorage.setPreference('premium_until', resolvedPremiumUntil ?? '');
                  if (profile?.data?.nickname) {
                    resolvedNickname = profile.data.nickname as string;
                    await AppStorage.setPreference('nickname', resolvedNickname);
                  }
                  resolvedBodyMetrics = {
                    heightCm: profile?.data?.heightCm ?? null,
                    weightKg: profile?.data?.weightKg ?? null,
                    bodyFatPercent: profile?.data?.bodyFatPercent ?? null,
                    restingHeartRate: profile?.data?.restingHeartRate ?? null,
                  };
                } else {
                  // 프리미엄이 아니면 Supabase 프로필을 로컬에 반영하지 않음
                  resolvedPremiumFlag = false;
                  resolvedPremiumUntil = null;
                  await AppStorage.setPreference('is_premium', 'false');
                  await AppStorage.setPreference('premium_until', '');
                  // 로컬 닉네임이 없으면 구글 프로필 이름을 기본으로 저장
                  const fallbackNick = resolvedNickname ?? result.user.name ?? '사용자';
                  await AppStorage.setPreference('nickname', fallbackNick);
                }
              } catch (profileFetchError) {
                console.warn('[LoginScreen] Supabase profile fetch error', profileFetchError);
              }
            }
          }
        } catch (sbError) {
          console.warn('[LoginScreen] Supabase sign-in error', sbError);
        }
      }

      // 프리미엄 아닌 경우 기본값으로 리셋
    if (!resolvedPremiumFlag) {
      await AppStorage.setPreference('is_premium', 'false');
      await AppStorage.setPreference('premium_until', '');
    }

    signIn({
      id: supabaseUid ?? firebaseUid,
      email: result.user.email,
      name: resolvedNickname ?? defaultNickname ?? result.user.name,
      avatar: result.user.avatar,
      provider: 'google',
    });

    // 프리미엄이면 원격에서 받은 바디 지표를 로컬 프로필에 반영
    if (resolvedPremiumFlag && resolvedBodyMetrics) {
      updateProfile({
        heightCm: resolvedBodyMetrics.heightCm ?? null,
        weightKg: resolvedBodyMetrics.weightKg ?? null,
        bodyFatPercent: resolvedBodyMetrics.bodyFatPercent ?? null,
        restingHeartRate: resolvedBodyMetrics.restingHeartRate ?? null,
      });
    }
    } catch (signInError) {
      console.warn('[LoginScreen] Google sign-in failed', signInError);
      const message = signInError instanceof Error ? signInError.message : '로그인에 실패했습니다.';
      setGeneralError(message);
      setUiLocked(false);
    }
  }, [googleSignIn, resetError, signIn]);

  const handleGuestSignIn = useCallback(async () => {
    try {
      const credential = await firebase.firebaseSignInAnonymously();

      const savedNickname = await AppStorage.getPreference('nickname');

      signIn({
        id: credential.user.uid,
        name: savedNickname ?? '게스트',
        provider: 'guest',
      });
    } catch (error: any) {
      console.warn('[LoginScreen] Anonymous login failed', error);
      Alert.alert('게스트 로그인 오류', error.message);
      // Fallback to local guest ID if firebase fails (e.g. offline)
      const savedNickname = await AppStorage.getPreference('nickname');
      signIn({
        id: `guest-${Date.now()}`,
        name: savedNickname ?? '게스트',
        provider: 'guest',
      });
    }
  }, [signIn]);

  const handleRotateHero = useCallback(() => {
    setHeroIndex((prev) => (prev + 1) % heroImages.length);
  }, [heroImages.length]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>Health Dog</Text>
          <Text style={styles.subtitle}>
            맞춤 운동 프로그램과 기록을{'\n'}
            한 곳에서 관리하세요.
          </Text>
        </View>

        <View style={styles.illustration}>
          <Pressable onPress={handleRotateHero} hitSlop={10}>
            <Image source={heroImages[heroIndex]} style={styles.logo} />
          </Pressable>
          <Text style={styles.illustrationHint}>이미지를 눌러 다른 버전 보기 ({heroIndex + 1}/{heroImages.length})</Text>
        </View>

        <View style={styles.buttonSection}>
          <Pressable
            onPress={handleGoogleSignIn}
            style={({ pressed }) => [
              styles.googleButton,
              (!isConfigured || !requestReady || !browserReady || loading || uiLocked) && styles.googleButtonDisabled,
              pressed && !(loading || uiLocked || !isConfigured || !requestReady || !browserReady) ? styles.googleButtonPressed : null,
            ]}
            disabled={!isConfigured || !requestReady || !browserReady || loading || uiLocked}
          >
            {loading || uiLocked ? (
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
  illustrationHint: {
    marginTop: 8,
    color: '#8C95A7',
    fontSize: 12,
  },
  logo: {
    width: 200,
    height: 200,
    borderRadius: 28,
    resizeMode: 'contain',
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
