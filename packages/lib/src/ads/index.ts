export type {
  AdProvider,
  BannerAdConfig,
  BannerAdProvider,
  InterstitialHandle,
  InterstitialOptions,
  RewardedHandle,
  RewardedInterstitialHandle,
  RewardedInterstitialOptions,
  RewardedOptions,
} from '../domain/ads/types';

export {
  useAppInterstitial,
  useAppRewarded,
  useAppRewardedInterstitial,
} from '../application/ads';

export {
  initAds,
  useAdmobInterstitial,
  useAdmobRewarded,
  useKakaoInterstitial,
  useKakaoRewarded,
  getBannerAdConfig,
} from '../infrastructure/ads';

export * from '../application/ads/config';

export { BannerAd } from '../interfaces/ads/BannerAd';
