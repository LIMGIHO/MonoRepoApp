import { useRewardedInterstitialAd } from 'react-native-google-mobile-ads';

import type {
  RewardedInterstitialHandle,
  RewardedInterstitialOptions,
} from '../../../domain/ads/types';

export function useAdmobRewardedInterstitial(
  { unitId, requestNonPersonalizedAdsOnly = true }: RewardedInterstitialOptions
): RewardedInterstitialHandle {
  const { isLoaded, isClosed, isEarnedReward, error, load, show } = useRewardedInterstitialAd(
    unitId,
    { requestNonPersonalizedAdsOnly }
  );

  return {
    isSupported: true,
    isLoaded,
    isClosed,
    isEarnedReward: isEarnedReward ?? false,
    error: error ?? null,
    load,
    show: async () => {
      await show();
    },
  };
}
