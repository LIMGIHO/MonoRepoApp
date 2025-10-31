import { useEffect } from 'react';
import { useRewardedAd } from 'react-native-google-mobile-ads';
import type { RewardedHandle, RewardedOptions } from '../../../domain/ads/types';

export function useAdmobRewarded(
  { unitId, requestNonPersonalizedAdsOnly = true }: RewardedOptions
): RewardedHandle {
  const { isLoaded, isClosed, isEarnedReward, error, load, show } = useRewardedAd(
    unitId,
    { requestNonPersonalizedAdsOnly }
  );

  useEffect(() => {
    if (!isLoaded) load();
  }, [isLoaded, load]);

  useEffect(() => {
    console.log('[Admob Rewarded status]', { isLoaded, isClosed, error });
  }, [isLoaded, isClosed, error]);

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
