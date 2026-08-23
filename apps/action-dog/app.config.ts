import { ExpoConfig } from 'expo/config';

const androidClientId =
  process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID ??
  '853048972814-hampd3qs881f3aflspdc39bbbpun00a9.apps.googleusercontent.com';

const admobAndroidAppId =
  process.env.EXPO_PUBLIC_ADMOB_ANDROID_APP_ID ?? 'ca-app-pub-9645594756662674~7786638014';

const admobIosAppId =
  process.env.EXPO_PUBLIC_ADMOB_IOS_APP_ID ?? 'ca-app-pub-3940256099942544~1458002511';

const config: ExpoConfig = {
  name: 'Action Dog',
  slug: 'action-dog',
  version: '1.1.0',
  orientation: 'portrait',
  icon: './assets/icon-square.png',
  scheme: 'actiondog',
  userInterfaceStyle: 'light',
  newArchEnabled: false,
  android: {
    edgeToEdgeEnabled: true,
    package: 'com.giholim.actiondog',
    versionCode: 7,
    // 라이브러리가 자기 매니페스트에 선언해 병합으로 딸려오는 권한 중 이 게임이 쓰지 않는 것들.
    // blockedPermissions는 merged manifest에 tools:node="remove"를 넣어 최종 APK에서 제거한다.
    // 스토어 상세 페이지의 "권한" 목록에 그대로 노출되는 값이라 설치 전환에 직접 영향을 준다.
    //
    // RECORD_AUDIO: expo-av가 녹음 API 때문에 선언. ActionDogAudioManager는 재생 전용이고
    //   setAudioModeAsync도 allowsRecordingIOS:false로 호출한다. 마이크는 쓰지 않는다.
    // SYSTEM_ALERT_WINDOW: RN 개발용 오버레이(디버그 메뉴/red box)용. 릴리스에서 불필요.
    // READ/WRITE_EXTERNAL_STORAGE: 공유 이미지는 캐시 디렉터리에 쓰고 expo-sharing으로
    //   시스템 공유 시트에 넘기므로 외부 저장소 접근이 필요 없다.
    //
    // 유지하는 것: INTERNET(랭킹/광고), VIBRATE·MODIFY_AUDIO_SETTINGS(둘 다 normal 등급이라
    // 런타임 동의도 없고 스토어 권한 목록에서도 문제되지 않는다), 광고 ID 계열(AdMob 필수).
    blockedPermissions: [
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
    ],
    adaptiveIcon: {
      foregroundImage: './assets/icon-foreground.png',
      backgroundColor: '#0b0f1f',
    },
    intentFilters: [
      {
        action: 'VIEW',
        category: ['BROWSABLE', 'DEFAULT'],
        data: [
          { scheme: 'actiondog' },
          { scheme: 'com.googleusercontent.apps.853048972814-hampd3qs881f3aflspdc39bbbpun00a9' },
        ],
      },
    ],
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.giholim.actiondog',
  },
  extra: {
    // BuildSeal(좌하단 배지)이 읽는 값. comment-filter / daily-health와 같은 규칙으로,
    // 릴리스를 낼 때 손으로 갱신한다. 자동 생성하지 않는 이유는 metro를 켤 때마다
    // 값이 바뀌면 "지금 폰에 깔린 게 어느 빌드인지"를 특정할 수 없기 때문이다.
    buildAuthor: 'Giho',
    buildDate: '2026-08-10',
    ads: {
      rewardedUnitIds: {
        android: process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID_ANDROID ?? '',
        ios: process.env.EXPO_PUBLIC_ADMOB_REWARDED_UNIT_ID_IOS ?? '',
      },
      rewardedInterstitialUnitIds: {
        android: process.env.EXPO_PUBLIC_ADMOB_REWARDED_INTERSTITIAL_UNIT_ID_ANDROID ?? 'ca-app-pub-9645594756662674/5121849839',
        ios: process.env.EXPO_PUBLIC_ADMOB_REWARDED_INTERSTITIAL_UNIT_ID_IOS ?? '',
      },
    },
    googleAuth: {
      expoClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_EXPO ?? '',
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS ?? '',
      androidClientId,
      webClientId: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? '',
    },
    supabase: {
      url: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://tpmnxbvhcebwlunfayll.supabase.co',
      anonKey:
        process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ??
        'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwbW54YnZoY2Vid2x1bmZheWxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQzMjkwODksImV4cCI6MjA3OTkwNTA4OX0.Xzspv_VEKdJF1DNnh9vSri6sFWd7hHYqm6Pyy_wV66s',
    },
  },
  plugins: [
    './plugins/with-android-api36',
    './plugins/with-legacy-back',
    './plugins/with-release-signing',
    'react-native-edge-to-edge',
    [
      'react-native-google-mobile-ads',
      {
        androidAppId: admobAndroidAppId,
        iosAppId: admobIosAppId,
      },
    ],
    './plugins/with-android-keyevent',
  ],
};

export default config;
