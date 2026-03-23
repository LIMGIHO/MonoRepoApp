import type {
  RewardedInterstitialHandle,
  RewardedInterstitialOptions,
} from '../../../domain/ads/types';

export function useKakaoRewardedInterstitial(
  _opts: RewardedInterstitialOptions
): RewardedInterstitialHandle {
  return {
    isSupported: false,
    isLoaded: false,
    isClosed: false,
    isEarnedReward: false,
    error: null,
    load: () => undefined,
    show: async () => undefined,
  };
}
