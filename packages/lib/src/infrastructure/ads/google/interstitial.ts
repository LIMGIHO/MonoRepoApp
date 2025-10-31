import { useEffect } from 'react';
import { useInterstitialAd } from 'react-native-google-mobile-ads';
import type { InterstitialHandle, InterstitialOptions } from '../../../domain/ads/types';

export function useAdmobInterstitial(
  { unitId, requestNonPersonalizedAdsOnly = true }: InterstitialOptions
): InterstitialHandle {
  const { isLoaded, isClosed, error, load, show } = useInterstitialAd(
    unitId,
    { requestNonPersonalizedAdsOnly }
  );

  useEffect(() => {
    if (!isLoaded) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded]);

  return {
    isSupported: true,
    isLoaded,
    isClosed,
    error: error ?? null,
    load,
    show: async () => {
      await show();
    },
  };
}
