import { useCallback, useEffect, useRef } from 'react';

import {
  ADMOB_REWARDED_INTERSTITIAL_UNIT,
  CURRENT_AD_PROVIDER,
  initAds,
  useAppRewardedInterstitial,
} from '@packages/lib/ads';

type ShowResult = {
  shown: boolean;
  earned: boolean;
  reason?: 'unsupported' | 'busy' | 'not_loaded' | 'error';
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useActionDogRewarded() {
  const rewarded = useAppRewardedInterstitial(CURRENT_AD_PROVIDER, {
    unitId: ADMOB_REWARDED_INTERSTITIAL_UNIT,
  });
  const showingRef = useRef(false);
  const initPromiseRef = useRef<Promise<void> | null>(null);
  const didPreloadRef = useRef(false);
  const isLoadedRef = useRef(rewarded.isLoaded);
  const isClosedRef = useRef(rewarded.isClosed);
  const isEarnedRef = useRef(rewarded.isEarnedReward);

  useEffect(() => {
    isLoadedRef.current = rewarded.isLoaded;
  }, [rewarded.isLoaded]);

  useEffect(() => {
    isClosedRef.current = rewarded.isClosed;
  }, [rewarded.isClosed]);

  useEffect(() => {
    isEarnedRef.current = rewarded.isEarnedReward;
  }, [rewarded.isEarnedReward]);

  useEffect(() => {
    if (initPromiseRef.current) {
      return;
    }
    initPromiseRef.current = initAds().catch((error) => {
      console.warn('[ActionDogAds] initAds failed', error);
    });
  }, []);

  useEffect(() => {
    if (!rewarded.isSupported || didPreloadRef.current) {
      return;
    }
    didPreloadRef.current = true;
    rewarded.load();
  }, [rewarded]);

  const ensureLoaded = useCallback(
    async (timeoutMs = 7000) => {
      await (initPromiseRef.current ?? Promise.resolve());
      if (isLoadedRef.current) {
        return true;
      }

      rewarded.load();
      const start = Date.now();
      while (!isLoadedRef.current && Date.now() - start < timeoutMs) {
        await sleep(150);
      }

      return isLoadedRef.current;
    },
    [rewarded],
  );

  const showIfEligible = useCallback(async (): Promise<ShowResult> => {
    if (!rewarded.isSupported) {
      return { shown: false, earned: false, reason: 'unsupported' };
    }
    if (showingRef.current) {
      return { shown: false, earned: false, reason: 'busy' };
    }

    showingRef.current = true;
    try {
      const loaded = await ensureLoaded();
      if (!loaded) {
        return { shown: false, earned: false, reason: 'not_loaded' };
      }

      await rewarded.show();

      const start = Date.now();
      while (!isClosedRef.current && Date.now() - start < 15000) {
        await sleep(100);
      }

      rewarded.load();
      return { shown: true, earned: Boolean(isEarnedRef.current) };
    } catch (error) {
      console.warn('[ActionDogAds] rewarded show failed', error);
      return { shown: false, earned: false, reason: 'error' };
    } finally {
      showingRef.current = false;
    }
  }, [ensureLoaded, rewarded]);

  return {
    showIfEligible,
    isAdSupported: rewarded.isSupported,
    isAdLoaded: rewarded.isLoaded,
  };
}
