import { Platform } from 'react-native';

import type { AdProvider } from '../../domain/ads/types';

export const CURRENT_AD_PROVIDER: AdProvider = 'admob';

export const TEST_INTERSTITIAL_ANDROID = 'ca-app-pub-3940256099942544/1033173712';
export const TEST_INTERSTITIAL_IOS = 'ca-app-pub-3940256099942544/4411468910';
export const PROD_INTERSTITIAL_ANDROID = 'ca-app-pub-xxxxxxxxxxxxxxxx/aaaaaaaaaa';
export const PROD_INTERSTITIAL_IOS = 'ca-app-pub-xxxxxxxxxxxxxxxx/bbbbbbbbbb';

export const ADMOB_INTERSTITIAL_UNIT =
  __DEV__
    ? (Platform.OS === 'ios' ? TEST_INTERSTITIAL_IOS : TEST_INTERSTITIAL_ANDROID)
    : (Platform.OS === 'ios' ? PROD_INTERSTITIAL_IOS : PROD_INTERSTITIAL_ANDROID);

export const TEST_REWARDED_ANDROID = 'ca-app-pub-3940256099942544/5224354917';
export const TEST_REWARDED_IOS = 'ca-app-pub-3940256099942544/1712485313';
export const PROD_REWARDED_ANDROID = 'ca-app-pub-9645594756662674/7393104314';
export const PROD_REWARDED_IOS = 'ca-app-pub-9645594756662674/7795626665';

export const ADMOB_REWARDED_UNIT =
  __DEV__
    ? (Platform.OS === 'ios' ? TEST_REWARDED_IOS : TEST_REWARDED_ANDROID)
    : (Platform.OS === 'ios' ? PROD_REWARDED_IOS : PROD_REWARDED_ANDROID);

export const KAKAO_INTERSTITIAL_UNIT = 'KAKAO_UNIT_ID_PLACEHOLDER';
export const KAKAO_REWARDED_UNIT = 'KAKAO_REWARDED_UNIT_PLACEHOLDER';
