import { useCallback, useEffect, useRef } from 'react';

import {
  ADMOB_INTERSTITIAL_UNIT,
  CURRENT_AD_PROVIDER,
  initAds,
  useAppInterstitial,
} from '@packages/lib/ads';

import { usePremiumContext } from '../../application/contexts/PremiumContext';

type ShowResult = {
  shown: boolean;
  reason?: 'premium' | 'unsupported' | 'busy' | 'not_loaded' | 'error';
};

type ShowOptions = {
  timeoutMs?: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useNonPremiumInterstitial() {
  const { isPremiumFlag, premiumUntil } = usePremiumContext();
  const interstitial = useAppInterstitial(CURRENT_AD_PROVIDER, { unitId: ADMOB_INTERSTITIAL_UNIT });
  const showingRef = useRef(false);
  const didPreloadRef = useRef(false);
  const isLoadedRef = useRef(interstitial.isLoaded);
  const initPromiseRef = useRef<Promise<void> | null>(null);

  const isPremiumForAds =
    Boolean(isPremiumFlag) && (premiumUntil ? premiumUntil.getTime() > Date.now() : true);

  useEffect(() => {
    isLoadedRef.current = interstitial.isLoaded;
  }, [interstitial.isLoaded]);

  useEffect(() => {
    if (initPromiseRef.current) {
      return;
    }
    initPromiseRef.current = initAds().catch((error) => {
      console.warn('[Ads] initAds failed', error);
    });
  }, []);

  useEffect(() => {
    if (!interstitial.isSupported) {
      return;
    }
    if (didPreloadRef.current) {
      return;
    }
    didPreloadRef.current = true;
    interstitial.load();
  }, [interstitial]);

  const ensureLoaded = useCallback(
    async (timeoutMs = 5000) => {
      await (initPromiseRef.current ?? Promise.resolve());
      if (isLoadedRef.current) {
        return true;
      }
      interstitial.load();
      const start = Date.now();
      while (!isLoadedRef.current && Date.now() - start < timeoutMs) {
        // Poll because react-native-google-mobile-ads' load() isn't awaitable.
        await sleep(150);
      }
      return isLoadedRef.current;
    },
    [interstitial]
  );

  const showIfEligible = useCallback(async (options?: ShowOptions): Promise<ShowResult> => {
    if (isPremiumForAds) {
      return { shown: false, reason: 'premium' };
    }
    if (!interstitial.isSupported) {
      return { shown: false, reason: 'unsupported' };
    }
    if (showingRef.current) {
      return { shown: false, reason: 'busy' };
    }
    showingRef.current = true;

    try {
      const loaded = await ensureLoaded(options?.timeoutMs ?? 5000);
      if (!loaded) {
        if (__DEV__) {
          console.log('[Ads] Interstitial not loaded within timeout');
        }
        return { shown: false, reason: 'not_loaded' };
      }
      await interstitial.show();
      interstitial.load();
      return { shown: true };
    } catch (error) {
      console.warn('[Ads] Interstitial show failed', error);
      return { shown: false, reason: 'error' };
    } finally {
      showingRef.current = false;
    }
  }, [ensureLoaded, interstitial, isPremiumForAds]);

  return {
    showIfEligible,
    isPremium: Boolean(isPremiumForAds),
    isAdSupported: interstitial.isSupported,
    isAdLoaded: interstitial.isLoaded,
  };
}
