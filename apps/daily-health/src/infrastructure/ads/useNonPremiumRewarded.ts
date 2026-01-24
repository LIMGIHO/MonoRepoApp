import { useCallback, useEffect, useRef } from 'react';

import { ADMOB_REWARDED_UNIT, CURRENT_AD_PROVIDER, initAds, useAppRewarded } from '@packages/lib/ads';

import { usePremiumContext } from '../../application/contexts/PremiumContext';

type ShowResult = {
  shown: boolean;
  earned: boolean;
  reason?: 'premium' | 'unsupported' | 'busy' | 'not_loaded' | 'error';
};

type ShowOptions = {
  timeoutMs?: number;
  settleTimeoutMs?: number;
};

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function useNonPremiumRewarded() {
  const { isPremiumFlag, premiumUntil } = usePremiumContext();
  const rewarded = useAppRewarded(CURRENT_AD_PROVIDER, { unitId: ADMOB_REWARDED_UNIT });
  const showingRef = useRef(false);
  const didPreloadRef = useRef(false);
  const isLoadedRef = useRef(rewarded.isLoaded);
  const isClosedRef = useRef(rewarded.isClosed);
  const isEarnedRef = useRef(rewarded.isEarnedReward);
  const earnedAtRef = useRef<number>(0);
  const initPromiseRef = useRef<Promise<void> | null>(null);

  const isPremiumForAds =
    Boolean(isPremiumFlag) && (premiumUntil ? premiumUntil.getTime() > Date.now() : true);

  useEffect(() => {
    isLoadedRef.current = rewarded.isLoaded;
  }, [rewarded.isLoaded]);

  useEffect(() => {
    isClosedRef.current = rewarded.isClosed;
  }, [rewarded.isClosed]);

  useEffect(() => {
    isEarnedRef.current = rewarded.isEarnedReward;
    if (rewarded.isEarnedReward) {
      earnedAtRef.current = Date.now();
    }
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
    if (!rewarded.isSupported) {
      return;
    }
    if (didPreloadRef.current) {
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

  const showIfEligible = useCallback(async (options?: ShowOptions): Promise<ShowResult> => {
    if (isPremiumForAds) {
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
      earnedAtRef.current = 0;
      await resetEarnedStateIfNeeded();
      const loaded = await ensureLoaded(options?.timeoutMs ?? 7000);
      if (!loaded) {
        return { shown: false, earned: false, reason: 'not_loaded' };
      }

      await rewarded.show();

      // Wait until either reward is earned or the ad is closed (or we time out).
      const start = Date.now();
      const settleTimeoutMs = options?.settleTimeoutMs ?? 15000;
      while (
        !isClosedRef.current &&
        earnedAtRef.current === 0 &&
        Date.now() - start < settleTimeoutMs
      ) {
        await sleep(100);
      }

      // Some adapters deliver "earned" slightly after close; allow a brief grace window.
      const graceStart = Date.now();
      while (
        earnedAtRef.current === 0 &&
        Date.now() - graceStart < 1500 &&
        Date.now() - start < settleTimeoutMs
      ) {
        await sleep(100);
      }

      const earned = earnedAtRef.current !== 0 || isEarnedRef.current;
      rewarded.load();

      return { shown: true, earned };
    } catch (error) {
      console.warn('[Ads] Rewarded show failed', error);
      return { shown: false, earned: false, reason: 'error' };
    } finally {
      showingRef.current = false;
    }
  }, [ensureLoaded, isPremiumForAds, resetEarnedStateIfNeeded, rewarded]);

  return {
    showIfEligible,
    isPremium: Boolean(isPremiumForAds),
    isAdSupported: rewarded.isSupported,
    isAdLoaded: rewarded.isLoaded,
  };
}
