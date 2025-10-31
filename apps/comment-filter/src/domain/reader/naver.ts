// src/features/reader/constants/naver.ts
import { Platform, Dimensions } from 'react-native';

/** 디바이스 크기 정보 */
const { width, height } = Dimensions.get('window');
const screenSize = Math.min(width, height); // 세로 기준으로 판단
const isTablet = screenSize >= 600; // 7인치 이상을 태블릿으로 간주 (일반적으로 600dp 이상)

/** 앱에서 사용하는 핵심 URL 상수 */
// 모바일용 (폰)
export const MOBILE_FEED_URL  = 'https://m.blog.naver.com/FeedList.naver';      // 로그인 후 홈(이웃 피드)
export const MOBILE_GUEST_URL = 'https://m.blog.naver.com/ranto28?tab=1';        // 게스트용 진입(지정 블로그 탭)

// 데스크톱/태블릿용 (더 넓은 화면)
export const DESKTOP_FEED_URL  = 'https://section.blog.naver.com/BlogHome.naver?directoryNo=0&currentPage=1&groupId=0'; // 데스크톱 피드
export const DESKTOP_GUEST_URL = 'https://blog.naver.com/ranto28';                // 데스크톱 게스트 블로그

// 현재 디바이스에 맞는 URL 선택
export const FEED_URL  = isTablet ? DESKTOP_FEED_URL : MOBILE_FEED_URL;
export const GUEST_URL = isTablet ? DESKTOP_GUEST_URL : MOBILE_GUEST_URL;
export const LOGIN_URL = 'https://nid.naver.com/nidlogin.login?mode=form&url=' + encodeURIComponent(FEED_URL);

/** User Agent 문자열 */
// 모바일 UA (폰용)
export const MOBILE_UA_IOS =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
export const MOBILE_UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';

// 태블릿 UA (태블릿용) - Mobile 키워드 포함으로 네이버 세션 호환성 확보
export const TABLET_UA_IOS =
  'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
export const TABLET_UA_ANDROID =
  'Mozilla/5.0 (Linux; Android 14; SM-T870) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Mobile Safari/537.36';

// 데스크톱 UA (큰 태블릿이나 데스크톱 경험용)
export const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';

/** 현재 디바이스에 맞춘 기본 UA */
export const MOBILE_UA = Platform.OS === 'ios' ? MOBILE_UA_IOS : MOBILE_UA_ANDROID;
export const TABLET_UA = Platform.OS === 'ios' ? TABLET_UA_IOS : TABLET_UA_ANDROID;
// 임시로 모든 디바이스에서 모바일 UA 사용 (세션 호환성 확보)
export const USER_AGENT = MOBILE_UA; // isTablet ? TABLET_UA : MOBILE_UA;

/** section.blog.naver.com 으로 시작하면 적절한 피드로 리다이렉트 */
export function toMobileStart(url: string): string {
  try {
    const u = new URL(url);
    return /^section\.blog\.naver\.com$/i.test(u.hostname) ? FEED_URL : url;
  } catch {
    return url;
  }
}

/** 디바이스 정보 출력 함수 (디버깅용) */
export function getDeviceInfo() {
  return {
    screenSize,
    isTablet,
    width,
    height,
    platform: Platform.OS,
    feedUrl: FEED_URL,
    guestUrl: GUEST_URL,
    userAgent: USER_AGENT
  };
}

/** 현재 URL이 앱에서 정의한 홈(FEED/GUEST)인지 */
export function isHomeUrl(u?: string): boolean {
  if (!u) return false;
  try {
    const href = new URL(u).href.replace(/\/$/, '');
    // 모바일과 데스크톱 버전 모두 확인
    return (
      href === FEED_URL.replace(/\/$/, '') ||
      href === GUEST_URL.replace(/\/$/, '') ||
      href === MOBILE_FEED_URL.replace(/\/$/, '') ||
      href === MOBILE_GUEST_URL.replace(/\/$/, '') ||
      href === DESKTOP_FEED_URL.replace(/\/$/, '') ||
      href === DESKTOP_GUEST_URL.replace(/\/$/, '')
    );
  } catch {
    return false;
  }
}

/** 시작 URL(피드/게스트/NID→피드) 여부 */
export function isStartUrl(u?: string): boolean {
  if (!u) return false;
  try {
    const x = new URL(u);
    const href = x.href.replace(/\/$/, '');
    // 현재 설정된 URL들과 모든 버전 확인
    if (
      href === FEED_URL.replace(/\/$/, '') || 
      href === GUEST_URL.replace(/\/$/, '') ||
      href === MOBILE_FEED_URL.replace(/\/$/, '') ||
      href === MOBILE_GUEST_URL.replace(/\/$/, '') ||
      href === DESKTOP_FEED_URL.replace(/\/$/, '') ||
      href === DESKTOP_GUEST_URL.replace(/\/$/, '')
    ) {
      return true;
    }
    // NID 로그인 화면이 FEED_URL로 돌아가도록 셋업된 경우도 시작 URL로 간주
    if (x.hostname.toLowerCase() === 'nid.naver.com' && /nidlogin\.login/i.test(x.pathname)) {
      const target = decodeURIComponent(x.searchParams.get('url') || '');
      const targetClean = target.replace(/\/$/, '');
      if (
        targetClean === FEED_URL.replace(/\/$/, '') ||
        targetClean === MOBILE_FEED_URL.replace(/\/$/, '') ||
        targetClean === DESKTOP_FEED_URL.replace(/\/$/, '')
      ) return true;
    }
  } catch {
    // ignore
  }
  return false;
}

/** 주어진 URL이 네이버 로그인(인증) 도메인인지 검사 */
export function isLoginDomain(u?: string): boolean {
  if (!u) return false;
  try {
    const host = new URL(u).hostname.toLowerCase();
    // nid/auth 하위 서브도메인까지 포함
    return (
      /(^|\.)nid\.naver\.com$/.test(host) ||
      /(^|\.)auth\.naver\.com$/.test(host)
    );
  } catch {
    return false;
  }
}