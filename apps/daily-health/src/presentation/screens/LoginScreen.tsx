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
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useGoogleOAuth } from '@packages/lib/auth';
import { firebase } from '@packages/lib';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Path } from 'react-native-svg';
import { supabase } from '../../infrastructure/supabase/supabase';

import { useAuthContext } from '../../application/contexts/AuthContext';
import { useStartModeContext } from '../../application/contexts/StartModeContext';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { SupabaseProfileService } from '../../application/services/supabaseProfileService';
import { useProfileContext } from '../../application/contexts/ProfileContext';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { RevenueCatService } from '@packages/lib/payment';
import { REVENUECAT_API_KEY } from '../../config/env';
import type { RootStackParamList } from '../navigation/types';

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  not_configured: 'Google OAuth 클라이언트 ID가 설정되지 않았습니다.',
  request_unavailable: 'Google 로그인 요청을 초기화하지 못했습니다.',
  refresh_failed: '저장된 인증 정보를 갱신하지 못했습니다. 다시 로그인해주세요.',
  prompt_failed: '로그인 흐름을 완료하지 못했습니다. 다시 시도해주세요.',
  user_info_failed: 'Google 사용자 정보를 불러오지 못했습니다.',
};

const debugLog = (...args: unknown[]) => {
  if (__DEV__) {
    console.log(...args);
  }
};

const GoogleGIcon = ({ size = 18 }: { size?: number }) => (
  <Svg width={size} height={size} viewBox="0 0 533.5 544.3">
    <Path
      d="M533.5 278.4c0-17.4-1.5-34.1-4.3-50.4H272v95.3h146.9c-6.3 34-25 62.7-53.3 81.9v68h86.2c50.4-46.5 81.7-115 81.7-194.8z"
      fill="#4285F4"
    />
    <Path
      d="M272 544.3c72.6 0 133.5-24.1 178-65.6l-86.2-68c-24 16.1-54.6 25.6-91.8 25.6-70.7 0-130.5-47.7-151.9-111.7h-89.9v70.3c44.3 87.9 135.5 149.4 241.8 149.4z"
      fill="#34A853"
    />
    <Path
      d="M120.1 324.6c-10.6-34-10.6-70.7 0-104.7V149.6h-89.9c-39 77.7-39 167.3 0 245l89.9-70.3z"
      fill="#FBBC05"
    />
    <Path
      d="M272 107.7c39.5-.6 77.6 14.4 106.5 41.9l79.3-79.3C410.1 24.3 346.4-2.9 272 0 165.5 0 74.3 61.4 30.1 149.6l89.9 70.3C141.5 155.4 201.3 107.7 272 107.7z"
      fill="#EA4335"
    />
  </Svg>
);

export const LoginScreen: React.FC = () => {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const { signIn, enterGuest } = useAuthContext();
  const { selectMode } = useStartModeContext();
  const { updateProfile } = useProfileContext();
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [browserReady, setBrowserReady] = useState(true);
  const [uiLocked, setUiLocked] = useState(false);
  const [rememberedEmail, setRememberedEmail] = useState<string | null>(null);
  const [storedRefreshToken, setStoredRefreshToken] = useState<string | null>(null);

  // 이전에 로그인했던 정보 불러오기
  useEffect(() => {
    Promise.all([
      AppStorage.getPreference('last_login_email'),
      SecureStore.getItemAsync('google_refresh_token'),
    ]).then(([email, token]) => {
      setRememberedEmail(email);
      setStoredRefreshToken(token);
    });
  }, []);
  // 프로그램 동기화(차이 비교/반영)는 홈의 ProgramListScreen에서 단일 모달로 처리합니다.

  // Android 에뮬레이터에서 첫 로그인 실패 방지
  useEffect(() => {
    if (Platform.OS === 'android') {
      // 백그라운드에서만 브라우저를 예열하고, 버튼은 즉시 활성화
      WebBrowser.coolDownAsync().then(() => {
        WebBrowser.warmUpAsync().catch(() => null);
      }).catch(() => null);
    }
  }, []);
  const heroImage = useMemo(() => require('../../../assets/main.png'), []);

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

  // Removed sensitive logging of googleAuthConfig


  const { loading, error, isConfigured, requestReady, signIn: googleSignIn, signInSilently, resetError } =
    useGoogleOAuth({
      config: googleAuthConfig,
      rememberedEmail,
      storedRefreshToken,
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

  const parsePremiumUntil = useCallback((value: unknown): number | null => {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
      return value;
    }
    if (typeof value !== 'string') {
      return null;
    }
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
      const asNumber = Number(trimmed);
      return Number.isFinite(asNumber) && asNumber > 0 ? asNumber : null;
    }
    const parsed = new Date(trimmed).getTime();
    return Number.isFinite(parsed) ? parsed : null;
  }, []);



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

  // (중복 팝업 방지) LoginScreen에서는 프로그램 차이 팝업을 띄우지 않습니다.

  const handleGoogleSignIn = useCallback(async () => {
    setGeneralError(null);
    resetError();
    setUiLocked(true);

    try {
      // 1. 자동 로그인 비활성화: 항상 계정 선택 팝업 사용
      // let result = await signInSilently();
      let result = null as Awaited<ReturnType<typeof signInSilently>> | null;

      // 2. 대화상자(팝업) 띄우기
      result = await googleSignIn();

      if (!result) {
        setUiLocked(false);
        return;
      }

      const googleUid = result.user.id;
      let supabaseUid: string | null = null;
      const idToken = result.tokens.idToken ?? null;
      debugLog('[LoginScreen] Google sign-in success', {
        hasIdToken: Boolean(idToken),
        hasAccessToken: Boolean(result.tokens.accessToken),
      });
      const savedNickname = await AppStorage.getPreference('nickname');
      const defaultNickname = savedNickname ?? result.user.name ?? null;

      // 다음 로그인을 위해 이메일 및 리프레시 토큰 기억
      if (result.user.email) {
        await AppStorage.setPreference('last_login_email', result.user.email);
        setRememberedEmail(result.user.email);
      }
      if (result.tokens.refreshToken) {
        await SecureStore.setItemAsync('google_refresh_token', result.tokens.refreshToken);
        setStoredRefreshToken(result.tokens.refreshToken);
      }

      let resolvedNickname = defaultNickname;
      let resolvedPremiumFlag = false;
      let resolvedPremiumUntil: string | null = null;
      let resolvedBodyMetrics: {
        heightCm?: number | null;
        weightKg?: number | null;
        bodyFatPercent?: number | null;
        restingHeartRate?: number | null;
      } | null = null;

      if (!idToken) {
        console.warn('[LoginScreen] Missing idToken after Google sign-in, aborting backend login');
        Alert.alert('로그인 오류', 'Google 로그인 토큰을 받지 못했습니다. 다시 시도해주세요.');
        setUiLocked(false);
        return;
      }

      // Supabase 세션 생성 (RLS 통과용)
      if (idToken) {
        try {
          // 이전 세션이 남아있으면 다른 계정으로 기록될 수 있어 강제 로그아웃
          await supabase.auth.signOut().catch(() => { });

          const { data, error } = await supabase.auth.signInWithIdToken({
            provider: 'google',
            token: idToken,
          });
          if (error) {
            console.warn('[LoginScreen] Supabase sign-in failed', error);
            Alert.alert('로그인 오류', 'Supabase 로그인에 실패했습니다. 잠시 후 다시 시도해주세요.');
            setUiLocked(false);
            return;
          } else {
            supabaseUid = data.user?.id ?? null;
            const { data: sessionData } = await supabase.auth.getSession();
            const sessionUid = sessionData.session?.user?.id ?? null;
            if (!sessionUid || (supabaseUid && sessionUid !== supabaseUid)) {
              console.warn('[LoginScreen] Supabase session mismatch');
              await supabase.auth.signOut().catch(() => { });
              Alert.alert('로그인 오류', '세션 확인에 실패했습니다. 다시 로그인해주세요.');
              setUiLocked(false);
              return;
            }
            await SecureStore.setItemAsync('google_id_token', idToken);
            if (supabaseUid) {
              try {
                await RevenueCatService.getInstance().initialize(REVENUECAT_API_KEY, supabaseUid);
                debugLog('[LoginScreen] RevenueCat initialized');
              } catch (rcError) {
                console.warn('[LoginScreen] RevenueCat initialize failed', rcError);
              }
            }
            // Load existing profile; 없으면 로컬만 사용
            if (supabaseUid) {
              try {
                const snapshot = await SupabaseProfileService.fetchProfile();
                const profile = snapshot.profile;
                // 프리미엄 판단: is_premium 이고, premium_until 이 없으면 평생 프리미엄으로 간주
                const premiumUntilMillis = parsePremiumUntil(profile?.premium_until);
                const isPremiumFromSupabase =
                  Boolean(profile?.is_premium) &&
                  (premiumUntilMillis == null || premiumUntilMillis > Date.now());

                if (!snapshot.exists && supabaseUid) {
                  debugLog('[LoginScreen] Profile not found, creating initial profile');
                  await SupabaseProfileService.ensureProfile(resolvedNickname ?? result.user.name ?? '사용자');
                }

                if (result.user.email) {
                  try {
                    await SupabaseProfileService.updateEmail(supabaseUid, result.user.email);
                  } catch (emailUpdateError) {
                    console.warn('[LoginScreen] Supabase email update failed', emailUpdateError);
                  }
                }

                if (isPremiumFromSupabase) {
                  resolvedPremiumFlag = true;
                  resolvedPremiumUntil = profile?.premium_until ?? null;
                  await AppStorage.setPreference(`is_premium:${supabaseUid}`, 'true');
                  await AppStorage.setPreference(`premium_until:${supabaseUid}`, resolvedPremiumUntil ?? '');
                }

                // 프리미엄 여부와 상관없이 닉네임 정보 로드 및 반영
                if (profile?.data?.nickname) {
                  resolvedNickname = profile.data.nickname as string;
                  await AppStorage.setPreference('nickname', resolvedNickname);
                } else if (resolvedNickname) {
                  // DB에 닉네임이 없지만 구글/임시 닉네임이 있으면 로컬 캐시
                  await AppStorage.setPreference('nickname', resolvedNickname);
                }

                if (isPremiumFromSupabase) {
                  resolvedBodyMetrics = {
                    heightCm: profile?.data?.heightCm ?? null,
                    weightKg: profile?.data?.weightKg ?? null,
                    bodyFatPercent: profile?.data?.bodyFatPercent ?? null,
                    restingHeartRate: profile?.data?.restingHeartRate ?? null,
                  };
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
      if (!resolvedPremiumFlag && supabaseUid) {
        await AppStorage.setPreference(`is_premium:${supabaseUid}`, 'false');
        await AppStorage.setPreference(`premium_until:${supabaseUid}`, '');
      }

      // Program sync prompt handled on home screen (ProgramListScreen).

      // Firestore 연동 기능(커뮤니티/프로그램 공유)을 위해 Firebase Auth에도 로그인
      try {
        if (!idToken) {
          console.warn('[LoginScreen] Firebase sign-in skipped: missing idToken');
        } else {
          const accessToken = result.tokens.accessToken ?? undefined;
          debugLog('[LoginScreen] Firebase credential attempt', {
            hasIdToken: Boolean(idToken),
            hasAccessToken: Boolean(accessToken),
          });
          const credential = firebase.GoogleAuthProvider.credential(idToken, accessToken);
          const fbResult = await firebase.firebaseSignInWithCredential(credential);
          debugLog('[LoginScreen] Firebase sign-in success', {
            hasUid: Boolean(fbResult.user?.uid),
            providerData: fbResult.user?.providerData?.map((p) => p?.providerId),
          });
        }
      } catch (fbError) {
        console.warn('[LoginScreen] Firebase sign-in failed', fbError);
        Alert.alert('로그인 알림', 'Firebase 연동에 실패했습니다. 일부 기능(커뮤니티 좋아요/공유)에 제한이 있을 수 있어요.');
      }

      // 0.5초 대기: 파이어베이스 인증 상태가 시스템 전체에 전파될 시간을 줍니다.
      await new Promise((resolve) => setTimeout(resolve, 500));

      await selectMode('workout');

      signIn({
        id: supabaseUid ?? googleUid,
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
  }, [googleSignIn, resetError, selectMode, signIn, updateProfile]);

  const handleGuestSignIn = useCallback(async () => {
    try {
      setUiLocked(true);
      setRememberedEmail(null);
      setStoredRefreshToken(null);

      // 원격 로그아웃 완료를 기다리지 않고 로컬 게스트 홈으로 즉시 전환합니다.
      await Promise.all([
        selectMode('workout'),
        enterGuest('게스트'),
      ]);
      navigation.replace('MainTabs');

      void (async () => {
        await supabase.auth.signOut().catch(() => { });
        await firebase.firebaseSignOut().catch(() => { });
        await AppStorage.setPreference('is_premium', 'false');
        await AppStorage.setPreference('premium_until', '');
        await SecureStore.deleteItemAsync('google_refresh_token');
        await AppStorage.setPreference('last_login_email', '');
        await SecureStore.deleteItemAsync('google_id_token');
        SyncService._isPremium = null;
        SyncService._lastCheck = 0;
        await AsyncStorage.removeItem('premium_status_cache');
      })();
    } catch (error: any) {
      console.warn('[LoginScreen] Guest sign-in failed', error);
      setUiLocked(false);
      Alert.alert('게스트 로그인 실패', '잠시 후 다시 시도해주세요.');
    }
  }, [enterGuest, navigation, selectMode]);

  const handleTimerEntry = useCallback(async () => {
    try {
      await selectMode('timer');
      navigation.replace('Hourglass');
    } catch (error) {
      console.warn('[LoginScreen] Timer mode save failed', error);
      Alert.alert('시작 화면 오류', '모래시계 시작 설정을 저장하지 못했습니다. 다시 시도해주세요.');
    }
  }, [navigation, selectMode]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.title}>어떻게 시작할까요?</Text>
          <Text style={styles.subtitle}>필요한 기능을 바로 골라 시작할 수 있어요.</Text>
        </View>

        <Pressable
          onPress={handleTimerEntry}
          style={({ pressed }) => [styles.timerCard, pressed ? styles.cardPressed : null]}
        >
          <Text style={styles.timerCardTitle}>⌛ 모래시계</Text>
          <Text style={styles.timerCardDescription}>로그인 없이 바로 타이머와 기록을 사용합니다.</Text>
        </Pressable>

        <View style={styles.workoutCard}>
          <View style={styles.workoutCardHeader}>
            <Image source={heroImage} style={styles.logo} />
            <View style={styles.workoutCardCopy}>
              <Text style={styles.workoutCardTitle}>운동 관리</Text>
              <Text style={styles.workoutCardDescription}>프로그램, 기록, 분석을 관리합니다.</Text>
            </View>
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
                <ActivityIndicator color="#4285F4" />
              ) : (
                <>
                  <View style={styles.googleIconWrapper}>
                    <GoogleGIcon size={18} />
                  </View>
                  <Text style={styles.googleButtonText}>Google로 계속하기</Text>
                </>
              )}
            </Pressable>
            <Pressable
              onPress={handleGuestSignIn}
              style={({ pressed }) => [styles.guestButton, pressed ? styles.guestButtonPressed : null]}
            >
              <Text style={styles.guestButtonText}>게스트로 계속하기</Text>
            </Pressable>
          </View>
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
  timerCard: {
    backgroundColor: '#153B2C',
    borderColor: '#27AE60',
    borderWidth: 1,
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
  },
  cardPressed: {
    opacity: 0.82,
  },
  timerCardTitle: {
    color: '#F3FFF8',
    fontSize: 21,
    fontWeight: '700',
  },
  timerCardDescription: {
    marginTop: 8,
    color: '#C8EED8',
    fontSize: 14,
    lineHeight: 20,
  },
  workoutCard: {
    backgroundColor: '#111827',
    borderColor: '#263244',
    borderWidth: 1,
    borderRadius: 18,
    padding: 18,
  },
  workoutCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 18,
  },
  logo: {
    width: 72,
    height: 72,
    borderRadius: 16,
    resizeMode: 'contain',
  },
  workoutCardCopy: {
    flex: 1,
    marginLeft: 14,
  },
  workoutCardTitle: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
  },
  workoutCardDescription: {
    marginTop: 6,
    color: '#AEB4BF',
    fontSize: 14,
  },
  buttonSection: {
    gap: 12,
  },
  googleButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#DADCE0',
    paddingVertical: 14,
    borderRadius: 12,
    gap: 10,
  },
  googleButtonDisabled: {
    opacity: 0.55,
  },
  googleButtonPressed: {
    opacity: 0.85,
  },
  googleIconWrapper: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  googleButtonText: {
    color: '#3C4043',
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
});
