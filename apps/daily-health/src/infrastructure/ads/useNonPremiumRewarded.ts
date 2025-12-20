import { useCallback, useEffect, useRef } from 'react';

import { ADMOB_REWARDED_UNIT, CURRENT_AD_PROVIDER, initAds, useAppRewarded } from '@packages/lib/ads';

import { usePremiumContext } from '../../application/contexts/PremiumContext';

type ShowResult = {
  shown: boolean;
  earned: boolean;
  reason?: 'premium' | 'unsupported' | 'busy' | 'not_loaded' | 'error';
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useNonPremiumRewarded() {
  const { isActivePremium } = usePremiumContext();
  const rewarded = useAppRewarded(CURRENT_AD_PROVIDER, { unitId: ADMOB_REWARDED_UNIT });
  const showingRef = useRef(false);
  const didPreloadRef = useRef(false);
  const isLoadedRef = useRef(rewarded.isLoaded);
  const isClosedRef = useRef(rewarded.isClosed);
  const isEarnedRef = useRef(rewarded.isEarnedReward);
  const initPromiseRef = useRef<Promise<void> | null>(null);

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
      console.warn('[Ads] initAds failed', error);
    });
  }, []);

  useEffect(() => {
    if (isActivePremium) {
      didPreloadRef.current = false;
      return;
    }
    if (!rewarded.isSupported) {
      return;
    }
    if (didPreloadRef.current) {
      return;
    }
    didPreloadRef.current = true;
    rewarded.load();
  }, [isActivePremium, rewarded]);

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
    [rewarded]
  );

  const resetEarnedStateIfNeeded = useCallback(async () => {
    if (!isEarnedRef.current) {
      return;
    }
    // Some adapters may keep the "earned" flag sticky across loads; force a reload attempt.
    rewarded.load();
    const start = Date.now();
    while (isEarnedRef.current && Date.now() - start < 1500) {
      await sleep(100);
    }
  }, [rewarded]);

  const showIfEligible = useCallback(async (): Promise<ShowResult> => {
    if (isActivePremium) {
      return { shown: false, earned: false, reason: 'premium' };
    }
    if (!rewarded.isSupported) {
      return { shown: false, earned: false, reason: 'unsupported' };
    }
    if (showingRef.current) {
      return { shown: false, earned: false, reason: 'busy' };
    }
    showingRef.current = true;
    try {
      await resetEarnedStateIfNeeded();
      const loaded = await ensureLoaded();
      if (!loaded) {
        return { shown: false, earned: false, reason: 'not_loaded' };
      }

      await rewarded.show();

      const start = Date.now();
      while (!isClosedRef.current && Date.now() - start < 8000) {
        await sleep(100);
      }
      // Some adapters may not flip isClosed/isEarned synchronously; give it a brief moment.
      await sleep(200);

      const earned = isEarnedRef.current;
      rewarded.load();

      return { shown: true, earned };
    } catch (error) {
      console.warn('[Ads] Rewarded show failed', error);
      return { shown: false, earned: false, reason: 'error' };
    } finally {
      showingRef.current = false;
    }
  }, [ensureLoaded, isActivePremium, rewarded]);

  return {
    showIfEligible,
    isPremium: Boolean(isActivePremium),
    isAdSupported: rewarded.isSupported,
    isAdLoaded: rewarded.isLoaded,
  };
}
