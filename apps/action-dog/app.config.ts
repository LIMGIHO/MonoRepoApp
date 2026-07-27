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
