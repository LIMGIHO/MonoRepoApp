export type {
  AdProvider,
  InterstitialHandle,
  InterstitialOptions,
  RewardedHandle,
  RewardedOptions,
} from '../domain/ads/types';

export {
  useAppInterstitial,
  useAppRewarded,
} from '../application/ads';

export {
  initAds,
  useAdmobInterstitial,
  useAdmobRewarded,
  useKakaoInterstitial,
  useKakaoRewarded,
} from '../infrastructure/ads';

export * from '../application/ads/config';
