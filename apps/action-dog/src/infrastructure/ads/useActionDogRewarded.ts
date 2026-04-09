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
  const closeSignalRef = useRef(rewarded.isClosed ? 1 : 0);
  const openSignalRef = useRef(rewarded.isClosed ? 0 : 1);

  useEffect(() => {
    isLoadedRef.current = rewarded.isLoaded;
  }, [rewarded.isLoaded]);

  useEffect(() => {
    isClosedRef.current = rewarded.isClosed;
    if (rewarded.isClosed) {
      closeSignalRef.current += 1;
      return;
    }
    openSignalRef.current += 1;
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

  const ensureInitialized = useCallback(async () => {
    await (initPromiseRef.current ?? Promise.resolve());
  }, []);

  const preload = useCallback(async () => {
    await ensureInitialized();
    if (!rewarded.isSupported || isLoadedRef.current || showingRef.current) {
      return;
    }
    rewarded.load();
  }, [ensureInitialized, rewarded]);

  const showIfEligible = useCallback(async (): Promise<ShowResult> => {
    if (!rewarded.isSupported) {
      return { shown: false, earned: false, reason: 'unsupported' };
    }
    if (showingRef.current) {
      return { shown: false, earned: false, reason: 'busy' };
    }

    showingRef.current = true;
    try {
      await ensureInitialized();
      if (!isLoadedRef.current) {
        rewarded.load();
        return { shown: false, earned: false, reason: 'not_loaded' };
      }

      // The hook keeps sticky booleans between ad sessions. Wait for a fresh
      // "opened" signal and a fresh "closed" signal so a stale close from the
      // previous ad cannot let the game resume behind the current ad.
      const closeSignalAtShow = closeSignalRef.current;
      const openSignalAtShow = openSignalRef.current;
      isClosedRef.current = false;
      isEarnedRef.current = false;
      await rewarded.show();

      const openStart = Date.now();
      while (openSignalRef.current === openSignalAtShow && Date.now() - openStart < 5000) {
        await sleep(50);
      }

      const closeStart = Date.now();
      while (closeSignalRef.current === closeSignalAtShow && Date.now() - closeStart < 45000) {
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
  }, [ensureInitialized, rewarded]);

  return {
    showIfEligible,
    preload,
    isAdSupported: rewarded.isSupported,
    isAdLoaded: rewarded.isLoaded,
  };
}
