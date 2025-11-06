import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';
import { User } from '@application/store/types';

/**
 * 인증 서비스 (비-Google 로그인 전용)
 * - Google 로그인은 공용 라이브러리(`@packages/lib/auth`)의 `useGoogleOAuth` 훅을 사용하세요.
 */
class AuthService {
  private static instance: AuthService;

  private constructor() {}

  static getInstance(): AuthService {
    if (!AuthService.instance) {
      AuthService.instance = new AuthService();
    }
    return AuthService.instance;
  }

  /**
   * Apple 로그인을 수행합니다 (iOS에서만 지원)
   * 현재는 expo-apple-authentication 패키지 도입 전까지 스텁 처리가 되어 있습니다.
   */
  async signInWithApple(): Promise<User> {
    try {
      if (Platform.OS !== 'ios') {
        throw new Error('Apple 로그인은 iOS에서만 지원됩니다');
      }

      throw new Error('Apple 로그인을 아직 지원하지 않습니다');
    } catch (error) {
      console.error('Apple sign in error:', error);
      throw new Error('Apple 로그인에 실패했습니다');
    }
  }

  /**
   * 익명 로그인을 수행합니다.
   */
  async signInAnonymously(): Promise<User> {
    try {
      const anonymousId = await Crypto.digestStringAsync(
        Crypto.CryptoDigestAlgorithm.SHA256,
        `${Date.now()}_${Math.random()}`,
        { encoding: Crypto.CryptoEncoding.HEX }
      );

      return {
        id: anonymousId,
        provider: 'anonymous',
      };
    } catch (error) {
      console.error('Anonymous sign in error:', error);
      throw new Error('익명 로그인에 실패했습니다');
    }
  }

  /**
   * 현재 플랫폼에서 지원되는 로그인 방법들을 반환합니다.
   * Google 로그인은 공용 훅을 사용하므로 제외합니다.
   */
  getSupportedProviders(): Array<'apple' | 'anonymous'> {
    const providers: Array<'apple' | 'anonymous'> = ['anonymous'];

    if (Platform.OS === 'ios') {
      providers.unshift('apple');
    }

    return providers;
  }

  /**
   * 로그아웃 훅 (추가 정리가 필요하다면 확장)
   */
  async signOut(): Promise<void> {
    console.log('User signed out');
  }
}

export const authService = AuthService.getInstance();
