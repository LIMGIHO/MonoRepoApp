import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

import { supabase } from '../../infrastructure/supabase/supabase';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';
import { RevenueCatService } from '@packages/lib/payment';
import { SupabaseProfileService } from '../services/supabaseProfileService';
import { derivePremiumStateFromCustomerInfo } from '../services/premiumStatus';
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
const PREMIUM_GRACE_MS = 12 * 60 * 60 * 1000;

const debugLog = (...args: unknown[]) => {
  if (__DEV__) {
    console.log(...args);
  }
};

const safeWarn = (message: string, error?: unknown) => {
  if (__DEV__ && error) {
    console.warn(message, error);
    return;
  }
  console.warn(message);
};

const safeError = (message: string, error?: unknown) => {
  if (__DEV__ && error) {
    console.error(message, error);
    return;
  }
  console.error(message);
};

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
  // [Grace Buffer] 실제 배포 기준: 만료 시간 + 12시간 유예.
  // 만료 직후 서버/스토어 동기화 지연으로 인한 오판을 줄입니다.
  // 실제 갱신 실패 시에는 isPremiumFlag가 false가 되거나, Polling이 중단되어 결국 비프리미엄이 됩니다.
  return state.premiumUntil.getTime() + PREMIUM_GRACE_MS > Date.now();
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
      // 로딩 상태 변경 제거: 백그라운드 갱신 시 UI 깜빡임 방지.
      // 초기 로딩은 useState 초기값(true)으로 커버됨.
      // setState((current) => ({ ...current, loading: true }));
      try {
        if (user?.provider === 'guest') {
          setState({ isPremiumFlag: false, premiumUntil: null, loading: false });
          return;
        }

        const userId = user?.id;
        const premiumKey = userId ? `is_premium:${userId}` : 'is_premium';
        const untilKey = userId ? `premium_until:${userId}` : 'premium_until';

        const [cachedFlag, cachedUntil] = await Promise.all([
          AppStorage.getPreference(premiumKey),
          AppStorage.getPreference(untilKey),
        ]);
        const cachedPremiumUntil = parsePremiumUntil(cachedUntil);
        const cachedIsPremiumFlag = cachedFlag === 'true';
        setState({ isPremiumFlag: cachedIsPremiumFlag, premiumUntil: cachedPremiumUntil, loading: true });

        const snapshot = await SupabaseProfileService.fetchProfile();
        let fetchedFlag = snapshot.profile ? Boolean(snapshot.profile.is_premium) : false;
        let fetchedUntil = snapshot.profile ? parsePremiumUntil(snapshot.profile.premium_until) : null;
        debugLog('[PremiumContext] Supabase profile snapshot', {
          hasProfile: Boolean(snapshot.profile),
          isPremium: snapshot.profile ? Boolean(snapshot.profile.is_premium) : false,
          hasPremiumUntil: Boolean(snapshot.profile?.premium_until),
        });

        if (user) {
          try {
            debugLog('[PremiumContext] Checking RevenueCat');
            try {
              await RevenueCatService.getInstance().logIn(user.id);
            } catch (loginError) {
              safeWarn('[PremiumContext] RC logIn failed before sync', loginError);
            }
            const rcInfo = await RevenueCatService.getInstance().getCustomerInfo();
            debugLog('[PremiumContext] RC CustomerInfo', {
              hasOriginalAppUserId: Boolean(rcInfo.originalAppUserId),
              activeEntitlements: Object.keys(rcInfo.entitlements.active),
              activeSubscriptions: rcInfo.activeSubscriptions,
              latestExpirationDate: rcInfo.latestExpirationDate,
            });
            const { isPremium: isActuallyPremium, expirationDate: rawRcUntilStr } = derivePremiumStateFromCustomerInfo(rcInfo);

            const finalRcUntil = rawRcUntilStr ? new Date(rawRcUntilStr) : null;
            const finalRcUntilStr = rawRcUntilStr;

            // [Grace Period] 화면/로컬 판단용으로만 사용하고, DB에는 저장하지 않습니다.
            const graceUntil =
              isActuallyPremium && finalRcUntil && finalRcUntil.getTime() <= Date.now()
                ? new Date(Date.now() + PREMIUM_GRACE_MS)
                : null;
            if (graceUntil) {
              debugLog('[PremiumContext] Active but expired (Grace Period). Local-only extension applied.');
            }

            const isDbExpired = fetchedFlag && fetchedUntil && fetchedUntil.getTime() < Date.now();

            if (isActuallyPremium) {
              // DB가 만료되었거나, 새로운(연장된) 만료일이 DB보다 최신인 경우 동기화
              if (!fetchedFlag || isDbExpired || (finalRcUntil && (!fetchedUntil || finalRcUntil.getTime() > fetchedUntil.getTime()))) {
                debugLog('[PremiumContext] Syncing premium status from RC to DB', { hasUntil: Boolean(finalRcUntilStr) });
                try {
                  await SupabaseProfileService.updatePremiumStatus(
                    user.id,
                    true,
                    finalRcUntilStr, // 연장된 날짜 사용
                    snapshot.profile?.data || { nickname: '사용자' }
                  );
                  debugLog('[PremiumContext] RC Sync Upsert success');
                } catch (upsertError) {
                  safeError('[PremiumContext] RC Sync Upsert failed', upsertError);
                }
              }
              fetchedFlag = true;
              fetchedUntil = graceUntil ?? finalRcUntil;
            }
          } catch (rcErr) {
            safeWarn('[PremiumContext] RC sync check failed', rcErr);
          }
        }

        const active = computeIsActivePremium({ isPremiumFlag: fetchedFlag, premiumUntil: fetchedUntil });

        const userIdForSet = user?.id;
        const premiumKeyToSet = userIdForSet ? `is_premium:${userIdForSet}` : 'is_premium';
        const untilKeyToSet = userIdForSet ? `premium_until:${userIdForSet}` : 'premium_until';

        await AppStorage.setPreference(premiumKeyToSet, active ? 'true' : 'false');
        await AppStorage.setPreference(untilKeyToSet, active && fetchedUntil ? fetchedUntil.toISOString() : '');

        debugLog('[PremiumContext] Premium resolved', {
          fetchedFlag,
          fetchedUntil: fetchedUntil ? fetchedUntil.toISOString() : null,
          isActivePremium: active,
        });

        setState({ isPremiumFlag: fetchedFlag, premiumUntil: fetchedUntil, loading: false });
      } catch (error) {
        safeWarn('[PremiumContext] refreshPremium failed', error);
        setState((current) => ({ ...current, loading: false }));
      } finally {
        refreshInFlightRef.current = null;
      }
    })();

    refreshInFlightRef.current = run;
    return run;
  }, [user]);

  useEffect(() => {
    if (user?.provider === 'guest') return;

    const initRC = async () => {
      try {
        await RevenueCatService.getInstance().initialize(REVENUECAT_API_KEY, user?.id);
      } catch (err) {
        safeWarn('[PremiumContext] RC init failed', err);
      }
    };
    initRC();
  }, [user]);

  // RevenueCat 실시간 상태 변화 감지 리스너
  useEffect(() => {
    const handleCustomerInfoUpdate = (info: any) => {
      debugLog('[PremiumContext] CustomerInfo updated via listener. Refreshing premium status...');
      refreshPremium().catch(console.error);
    };
    RevenueCatService.getInstance().addCustomerInfoUpdateListener(handleCustomerInfoUpdate);

    return () => {
      RevenueCatService.getInstance().removeCustomerInfoUpdateListener(handleCustomerInfoUpdate);
    };
  }, [refreshPremium]);

  useEffect(() => {
    refreshPremium().catch(() => null);
  }, [refreshPremium, user?.id, user?.provider]);

  useEffect(() => {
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
    const remainingMs = state.premiumUntil.getTime() + PREMIUM_GRACE_MS - Date.now();
    if (!Number.isFinite(remainingMs) || remainingMs <= 0) {
      return;
    }
    const timer = setTimeout(() => {
      setState((current) => ({ ...current }));
    }, remainingMs + 500);
    return () => clearTimeout(timer);
  }, [state.premiumUntil]);

  useEffect(() => {
    if (!state.isPremiumFlag || !state.premiumUntil || user?.provider === 'guest') return;
    const timeUntilExpiry = state.premiumUntil.getTime() - Date.now();

    // 만료 + 12시간 유예 구간까지만 갱신 여부를 주기적으로 확인 (네트워크 낭비 방지)
    // 만료 전이면 만료 시점+2초에 시도, 만료 후면 1분마다 재시도
    if (timeUntilExpiry > -PREMIUM_GRACE_MS) {
      let delay = 30000;
      if (timeUntilExpiry > 0) {
        // 만료 전: 만료 시점 바로 뒤
        delay = Math.max(2000, timeUntilExpiry + 2000);
      } else {
        // 만료 후: 1분 간격 폴링
        delay = 60000;
      }

      debugLog(
        `[PremiumContext] Expiry re-verification scheduled in ${Math.round(delay / 1000)}s (remaining: ${Math.round(timeUntilExpiry / 1000)}s)`
      );
      const timer = setTimeout(() => {
        debugLog('[PremiumContext] Expiry reached/passed, re-verifying with RevenueCat...');
        refreshPremium();
      }, delay);
      return () => clearTimeout(timer);
    } else {
      // 유예 구간을 지나면 더 이상 자동 확인하지 않음 (수동 갱신 필요)
      debugLog('[PremiumContext] Expiry polling stopped (expired beyond grace window).');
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
