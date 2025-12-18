import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { supabase } from '../../infrastructure/supabase/supabase';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';

type PremiumState = {
  isPremiumFlag: boolean;
  premiumUntil: Date | null;
  loading: boolean;
};

type PremiumContextValue = {
  loadingPremium: boolean;
  isPremiumFlag: boolean;
  premiumUntil: Date | null;
  isActivePremium: boolean;
  refreshPremium: () => Promise<void>;
};

const PremiumContext = createContext<PremiumContextValue | undefined>(undefined);

const parsePremiumUntil = (value: unknown): Date | null => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
  }

  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  // Supabase can sometimes return timestamp-like values as numeric strings.
  if (/^\d+$/.test(trimmed)) {
    const asNumber = Number(trimmed);
    if (Number.isFinite(asNumber) && asNumber > 0) {
      const parsed = new Date(asNumber);
      return Number.isFinite(parsed.getTime()) ? parsed : null;
    }
  }
  const parsed = new Date(trimmed);
  return Number.isFinite(parsed.getTime()) ? parsed : null;
};

const computeIsActivePremium = (state: Pick<PremiumState, 'isPremiumFlag' | 'premiumUntil'>): boolean => {
  if (!state.isPremiumFlag) {
    return false;
  }
  if (!state.premiumUntil) {
    return true;
  }
  return state.premiumUntil.getTime() > Date.now();
};

export const PremiumProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthContext();
  const [state, setState] = useState<PremiumState>({
    isPremiumFlag: false,
    premiumUntil: null,
    loading: true,
  });

  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const refreshPremium = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const run = (async () => {
      setState((current) => ({ ...current, loading: true }));
      try {
        // Guest: always non-premium (no cloud features).
        if (user?.provider === 'guest') {
          setState({ isPremiumFlag: false, premiumUntil: null, loading: false });
          return;
        }

        // Fast path: use locally cached flags immediately while network fetch happens.
        const [cachedFlag, cachedUntil] = await Promise.all([
          AppStorage.getPreference('is_premium'),
          AppStorage.getPreference('premium_until'),
        ]);
        const cachedPremiumUntil = parsePremiumUntil(cachedUntil);
        const cachedIsPremiumFlag = cachedFlag === 'true';
        setState({ isPremiumFlag: cachedIsPremiumFlag, premiumUntil: cachedPremiumUntil, loading: true });

        const { data: { session } } = await supabase.auth.getSession();
        const userId = session?.user?.id ?? null;
        if (!userId) {
          // No Supabase session: treat as non-premium (even if app auth exists).
          setState({ isPremiumFlag: false, premiumUntil: null, loading: false });
          return;
        }

        const { data, error } = await supabase
          .from('profiles')
          .select('is_premium, premium_until')
          .eq('user_id', userId)
          .single();

        if (error || !data) {
          // Keep cached values if fetch fails (prevents UI from flickering to "무료" incorrectly).
          setState((current) => ({ ...current, loading: false }));
          return;
        }

        const profileData = data as any;
        const fetchedFlag = Boolean(profileData.is_premium);
        const fetchedUntil = parsePremiumUntil(profileData.premium_until);
        const active = computeIsActivePremium({ isPremiumFlag: fetchedFlag, premiumUntil: fetchedUntil });

        // Persist a normalized cache so all screens behave consistently even without refetch.
        await AppStorage.setPreference('is_premium', active ? 'true' : 'false');
        await AppStorage.setPreference('premium_until', active && fetchedUntil ? fetchedUntil.toISOString() : '');

        setState({ isPremiumFlag: fetchedFlag, premiumUntil: fetchedUntil, loading: false });
      } catch (error) {
        console.warn('[PremiumContext] refreshPremium failed', error);
        // Keep whatever we currently have (usually cached) on unexpected errors.
        setState((current) => ({ ...current, loading: false }));
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = run;
    return run;
  }, [user]);

  useEffect(() => {
    refreshPremium().catch(() => null);
  }, [refreshPremium, user?.id, user?.provider]);

  useEffect(() => {
    // Ensure premium state stays in sync even when Supabase session becomes available after the app-level signIn.
    const { data } = supabase.auth.onAuthStateChange(() => {
      refreshPremium().catch(() => null);
    });
    return () => {
      data.subscription.unsubscribe();
    };
  }, [refreshPremium]);

  useEffect(() => {
    if (!state.premiumUntil) {
      return;
    }
    const remainingMs = state.premiumUntil.getTime() - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      return;
    }
    const timer = setTimeout(() => {
      // Force a re-render so `isActivePremium` flips when the expiry moment passes.
      setState((current) => ({ ...current }));
    }, remainingMs + 500);
    return () => clearTimeout(timer);
  }, [state.premiumUntil]);

  const value = useMemo<PremiumContextValue>(() => {
    const isActivePremium = computeIsActivePremium(state);
    return {
      loadingPremium: state.loading,
      isPremiumFlag: state.isPremiumFlag,
      premiumUntil: state.premiumUntil,
      isActivePremium,
      refreshPremium,
    };
  }, [refreshPremium, state]);

  return <PremiumContext.Provider value={value}>{children}</PremiumContext.Provider>;
};

export const usePremiumContext = (): PremiumContextValue => {
  const value = useContext(PremiumContext);
  if (!value) {
    throw new Error('usePremiumContext must be used within PremiumProvider');
  }
  return value;
};
