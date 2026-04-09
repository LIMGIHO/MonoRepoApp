import { Platform } from 'react-native';
import Constants from 'expo-constants';

import type { AdProvider } from '../../domain/ads/types';

export const CURRENT_AD_PROVIDER: AdProvider = 'admob';

export const TEST_INTERSTITIAL_ANDROID = 'ca-app-pub-3940256099942544/1033173712';
export const TEST_INTERSTITIAL_IOS = 'ca-app-pub-3940256099942544/4411468910';
export const PROD_INTERSTITIAL_ANDROID = 'ca-app-pub-xxxxxxxxxxxxxxxx/aaaaaaaaaa';
export const PROD_INTERSTITIAL_IOS = 'ca-app-pub-xxxxxxxxxxxxxxxx/bbbbbbbbbb';

type AdsExtraConfig = {
  ads?: {
    interstitialUnitIds?: {
      android?: string;
      ios?: string;
    };
    rewardedUnitIds?: {
      android?: string;
      ios?: string;
    };
    rewardedInterstitialUnitIds?: {
      android?: string;
      ios?: string;
    };
  };
};

const getExtraConfig = (): AdsExtraConfig | null => {
  const extra = Constants.expoConfig?.extra as AdsExtraConfig | undefined;
  return extra ?? null;
};

const resolveExtraUnitId = (
  key: 'interstitialUnitIds' | 'rewardedUnitIds' | 'rewardedInterstitialUnitIds'
): string | null => {
  const extra = getExtraConfig();
  const unitId =
    Platform.OS === 'ios'
      ? extra?.ads?.[key]?.ios
      : extra?.ads?.[key]?.android;
  if (typeof unitId !== 'string') {
    return null;
  }
  const trimmed = unitId.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const isValidAdUnitId = (value: string) => /^ca-app-pub-\d{16}\/\d{10}$/.test(value.trim());

let didWarnInvalidProdInterstitial = false;
let didWarnInvalidProdRewarded = false;

const resolveInterstitialUnitId = (): string => {
  const test = Platform.OS === 'ios' ? TEST_INTERSTITIAL_IOS : TEST_INTERSTITIAL_ANDROID;
  if (__DEV__) {
    return test;
  }

  const extra = resolveExtraUnitId('interstitialUnitIds');
  if (extra && isValidAdUnitId(extra)) {
    return extra;
  }

  const prod = Platform.OS === 'ios' ? PROD_INTERSTITIAL_IOS : PROD_INTERSTITIAL_ANDROID;
  if (isValidAdUnitId(prod)) {
    return prod;
  }

  if (!didWarnInvalidProdInterstitial) {
    didWarnInvalidProdInterstitial = true;
    console.warn(
      '[Ads] Invalid production interstitial unit ID; falling back to AdMob test unit. Configure expo.extra.ads.interstitialUnitIds.* for release builds.'
    );
  }
  return test;
};

export const ADMOB_INTERSTITIAL_UNIT = resolveInterstitialUnitId();

export const TEST_REWARDED_ANDROID = 'ca-app-pub-3940256099942544/5224354917';
export const TEST_REWARDED_IOS = 'ca-app-pub-3940256099942544/1712485313';
export const PROD_REWARDED_ANDROID = 'ca-app-pub-9645594756662674/7393104314';
export const PROD_REWARDED_IOS = 'ca-app-pub-9645594756662674/7795626665';

const resolveRewardedUnitId = (): string => {
  const test = Platform.OS === 'ios' ? TEST_REWARDED_IOS : TEST_REWARDED_ANDROID;
  if (__DEV__) {
    return test;
  }

  const extra = resolveExtraUnitId('rewardedUnitIds');
  if (extra && isValidAdUnitId(extra)) {
    return extra;
  }

  const prod = Platform.OS === 'ios' ? PROD_REWARDED_IOS : PROD_REWARDED_ANDROID;
  if (isValidAdUnitId(prod)) {
    return prod;
  }

  if (!didWarnInvalidProdRewarded) {
    didWarnInvalidProdRewarded = true;
    console.warn(
      '[Ads] Invalid production rewarded unit ID; falling back to AdMob test unit. Configure expo.extra.ads.rewardedUnitIds.* for release builds.'
    );
  }
  return test;
};

export const ADMOB_REWARDED_UNIT = resolveRewardedUnitId();

export const TEST_REWARDED_INTERSTITIAL_ANDROID = 'ca-app-pub-3940256099942544/5354046379';
export const TEST_REWARDED_INTERSTITIAL_IOS = 'ca-app-pub-3940256099942544/6978759866';
export const PROD_REWARDED_INTERSTITIAL_ANDROID = 'ca-app-pub-9645594756662674/5121849839';
export const PROD_REWARDED_INTERSTITIAL_IOS = 'ca-app-pub-xxxxxxxxxxxxxxxx/dddddddddd';

let didWarnInvalidProdRewardedInterstitial = false;

const resolveRewardedInterstitialUnitId = (): string => {
  const test = Platform.OS === 'ios' ? TEST_REWARDED_INTERSTITIAL_IOS : TEST_REWARDED_INTERSTITIAL_ANDROID;
  if (__DEV__) {
    return test;
  }

  const extra = resolveExtraUnitId('rewardedInterstitialUnitIds');
  if (extra && isValidAdUnitId(extra)) {
    return extra;
  }

  const prod =
    Platform.OS === 'ios' ? PROD_REWARDED_INTERSTITIAL_IOS : PROD_REWARDED_INTERSTITIAL_ANDROID;
  if (isValidAdUnitId(prod)) {
    return prod;
  }

  if (!didWarnInvalidProdRewardedInterstitial) {
    didWarnInvalidProdRewardedInterstitial = true;
    console.warn(
      '[Ads] Invalid production rewarded interstitial unit ID; falling back to AdMob test unit. Configure expo.extra.ads.rewardedInterstitialUnitIds.* for release builds.'
    );
  }
  return test;
};

export const ADMOB_REWARDED_INTERSTITIAL_UNIT = resolveRewardedInterstitialUnitId();

export const KAKAO_INTERSTITIAL_UNIT = 'KAKAO_UNIT_ID_PLACEHOLDER';
export const KAKAO_REWARDED_UNIT = 'KAKAO_REWARDED_UNIT_PLACEHOLDER';
