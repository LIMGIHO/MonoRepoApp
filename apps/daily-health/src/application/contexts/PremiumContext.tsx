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
  // [Optimistic Premium] 만료 시간이 조금 지났더라도(10분), 서버 확인(Polling) 중일 수 있으므로
  // 즉시 비프리미엄으로 전환하지 않고 잠시 유예(Grace Buffer)를 줍니다.
  // 실제 갱신 실패 시에는 isPremiumFlag가 false가 되거나, Polling이 중단되어 결국 비프리미엄이 됩니다.
  return state.premiumUntil.getTime() > Date.now() - 600000;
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
        if (snapshot.profile) {
          console.log('[PremiumContext] Supabase profile snapshot', {
            user_id: snapshot.profile.user_id,
            is_premium: snapshot.profile.is_premium,
            premium_until: snapshot.profile.premium_until,
            updated_at: snapshot.profile.updated_at,
          });
        } else {
          console.log('[PremiumContext] Supabase profile snapshot: none');
        }

        if (user) {
          try {
            console.log('[PremiumContext] Checking RevenueCat for user:', user.id);
            try {
              await RevenueCatService.getInstance().logIn(user.id);
            } catch (loginError) {
              console.warn('[PremiumContext] RC logIn failed before sync', loginError);
            }
            const rcInfo = await RevenueCatService.getInstance().getCustomerInfo();
            console.log('[PremiumContext] RC CustomerInfo', {
              appUserId: rcInfo.appUserId,
              originalAppUserId: rcInfo.originalAppUserId,
              activeEntitlements: Object.keys(rcInfo.entitlements.active),
              activeSubscriptions: rcInfo.activeSubscriptions,
              latestExpirationDate: rcInfo.latestExpirationDate,
              allExpirationDates: rcInfo.allExpirationDates,
            });
            const { isPremium: isActuallyPremium, expirationDate: rawRcUntilStr } = derivePremiumStateFromCustomerInfo(rcInfo);

            const finalRcUntil = rawRcUntilStr ? new Date(rawRcUntilStr) : null;
            const finalRcUntilStr = rawRcUntilStr;

            // [Grace Period] 화면/로컬 판단용으로만 사용하고, DB에는 저장하지 않습니다.
            const graceUntil =
              isActuallyPremium && finalRcUntil && finalRcUntil.getTime() <= Date.now()
                ? new Date(Date.now() + 300000)
                : null;
            if (graceUntil) {
              console.log('[PremiumContext] Active but expired (Grace Period). Local-only extend by 5 mins.');
            }

            const isDbExpired = fetchedFlag && fetchedUntil && fetchedUntil.getTime() < Date.now();

            if (isActuallyPremium) {
              // DB가 만료되었거나, 새로운(연장된) 만료일이 DB보다 최신인 경우 동기화
              if (!fetchedFlag || isDbExpired || (finalRcUntil && (!fetchedUntil || finalRcUntil.getTime() > fetchedUntil.getTime()))) {
                console.log('[PremiumContext] Syncing premium status from RC to DB (until:', finalRcUntilStr, ')');
                try {
                  await SupabaseProfileService.updatePremiumStatus(
                    user.id,
                    true,
                    finalRcUntilStr, // 연장된 날짜 사용
                    snapshot.profile?.data || { nickname: '사용자' }
                  );
                  console.log('[PremiumContext] RC Sync Upsert success');
                } catch (upsertError) {
                  console.error('[PremiumContext] RC Sync Upsert failed:', upsertError);
                }
              }
              fetchedFlag = true;
              fetchedUntil = graceUntil ?? finalRcUntil;
            }
          } catch (rcErr) {
            console.warn('[PremiumContext] RC sync check failed', rcErr);
          }
        }

        const active = computeIsActivePremium({ isPremiumFlag: fetchedFlag, premiumUntil: fetchedUntil });

        const userIdForSet = user?.id;
        const premiumKeyToSet = userIdForSet ? `is_premium:${userIdForSet}` : 'is_premium';
        const untilKeyToSet = userIdForSet ? `premium_until:${userIdForSet}` : 'premium_until';

        await AppStorage.setPreference(premiumKeyToSet, active ? 'true' : 'false');
        await AppStorage.setPreference(untilKeyToSet, active && fetchedUntil ? fetchedUntil.toISOString() : '');

        console.log('[PremiumContext] Premium resolved', {
          fetchedFlag,
          fetchedUntil: fetchedUntil ? fetchedUntil.toISOString() : null,
          isActivePremium: active,
        });

        setState({ isPremiumFlag: fetchedFlag, premiumUntil: fetchedUntil, loading: false });
      } catch (error) {
        console.warn('[PremiumContext] refreshPremium failed', error);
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
        console.warn('[PremiumContext] RC init failed', err);
      }
    };
    initRC();
  }, [user]);

  // RevenueCat 실시간 상태 변화 감지 리스너
  useEffect(() => {
    const handleCustomerInfoUpdate = (info: any) => {
      console.log('[PremiumContext] CustomerInfo updated via Listener. Refreshing premium status...');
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
    const remainingMs = state.premiumUntil.getTime() - Date.now();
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

    // 만료 10분 후까지만 갱신 여부를 주기적으로 확인 (네트워크 낭비 방지)
    // 만료 전이면 만료 시점+2초에 시도, 만료 후면 1분마다 재시도
    if (timeUntilExpiry > -600000) { // -10 minutes limit
      let delay = 30000;
      if (timeUntilExpiry > 0) {
        // 만료 전: 만료 시점 바로 뒤
        delay = Math.max(2000, timeUntilExpiry + 2000);
      } else {
        // 만료 후: 1분 간격 폴링
        delay = 60000;
      }

      console.log(`[PremiumContext] Expiry re-verification scheduled in ${Math.round(delay / 1000)}s (remaining: ${Math.round(timeUntilExpiry / 1000)}s)`);
      const timer = setTimeout(() => {
        console.log('[PremiumContext] Expiry reached/passed, re-verifying with RevenueCat...');
        refreshPremium();
      }, delay);
      return () => clearTimeout(timer);
    } else {
      // 10분 이상 지났으면 더 이상 자동 확인하지 않음 (수동 갱신 필요)
      console.log('[PremiumContext] Expiry polling stopped (expired > 10m).');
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
