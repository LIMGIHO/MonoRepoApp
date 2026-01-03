import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { CustomerInfo, PurchasesPackage } from 'react-native-purchases';

import { supabase } from '../../infrastructure/supabase/supabase';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';
import { RevenueCatService } from '@packages/lib/payment';
import { REVENUECAT_API_KEY } from '../../config/env';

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
        let fetchedFlag = Boolean(profileData.is_premium);
        let fetchedUntil = parsePremiumUntil(profileData.premium_until);

        // [정기 결제/갱신 체크] RevenueCat과 비교하여 최신 만료일 동기화
        if (user) {
          try {
            const rcInfo = await RevenueCatService.getInstance().getCustomerInfo();
            const rcUntilStr = rcInfo.latestExpirationDate;
            const rcUntil = rcUntilStr ? new Date(rcUntilStr) : null;

            // RC의 만료일이 현재 DB 날짜보다 나중이라면 (정기 결제 등 발생) DB 업데이트
            if (rcUntil && (!fetchedUntil || rcUntil.getTime() > fetchedUntil.getTime())) {
              console.log('[PremiumContext] Auto-syncing renewed date from RC:', rcUntilStr);
              fetchedFlag = true;
              fetchedUntil = rcUntil;

              // DB 동기화 (비동기로 실행하여 UI 블로킹 방지)
              (supabase as any)
                .from('profiles')
                .update({
                  is_premium: true,
                  premium_until: rcUntilStr,
                  updated_at: Date.now()
                })
                .eq('user_id', user.id)
                .then(({ error: upErr }: any) => {
                  if (upErr) console.warn('[PremiumContext] Auto DB sync failed', upErr);
                });
            }
          } catch (rcErr) {
            console.warn('[PremiumContext] RC sync check skipped or failed', rcErr);
          }
        }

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

  // RevenueCat Listener & Init
  useEffect(() => {
    if (user?.provider === 'guest') return;

    const initRC = async () => {
      try {
        await RevenueCatService.getInstance().initialize(REVENUECAT_API_KEY, user?.id);
        const info = await RevenueCatService.getInstance().getCustomerInfo();
        // RC 상태에 따라 로컬 상태 동기화
        if (Object.keys(info.entitlements.active).length > 0) {
          setState(prev => ({ ...prev, isPremiumFlag: true }));
        }
      } catch (err) {
        console.warn('[PremiumContext] RC init failed', err);
      }
    };

    initRC();

    // Purchases.addCustomerInfoUpdateListener (Optional, Service에 구현하여 사용 가능)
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

  // [만료 관리] 앱이 켜져 있는 동안 만료 시각이 되면 RevenueCat에 재검증 요청
  useEffect(() => {
    if (!state.isPremiumFlag || !state.premiumUntil || user?.provider === 'guest') return;

    const timeUntilExpiry = state.premiumUntil.getTime() - Date.now();

    // 이미 만료되었거나 60초 이내로 남은 경우 재검증 예약
    // (서버 시차를 고려하여 만료 2초 후에 체크하도록 설정)
    if (timeUntilExpiry > -30000) { // 최근 30초 내 만료 포함
      const delay = Math.max(timeUntilExpiry + 2000, 1000); // 최소 1초 후

      console.log(`[PremiumContext] Expiry re-verification scheduled in ${Math.round(delay / 1000)}s`);

      const timer = setTimeout(() => {
        console.log('[PremiumContext] Expiry reached, re-verifying with RevenueCat...');
        refreshPremium();
      }, delay);

      return () => clearTimeout(timer);
    }
  }, [state.isPremiumFlag, state.premiumUntil, refreshPremium, user?.provider]);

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
