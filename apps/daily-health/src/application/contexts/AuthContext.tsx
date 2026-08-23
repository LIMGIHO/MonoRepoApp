import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';

import { AppStorage } from '../../infrastructure/storage/appStorage';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { firebase } from '@packages/lib';
import { supabase } from '../../infrastructure/supabase/supabase';
import { GuestIdentityStore } from '../services/guestIdentityStore';

export type AuthProvider = 'google' | 'guest';

export type AuthUser = {
  id: string;
  email?: string;
  name?: string;
  avatar?: string | null;
  provider: AuthProvider;
};

type AuthContextValue = {
  user: AuthUser | null;
  initializing: boolean;
  signIn: (user: AuthUser) => void;
  enterGuest: (name?: string) => Promise<AuthUser>;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const createGuestUuid = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }

  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
};

const guestIdentityStore = new GuestIdentityStore(AppStorage, createGuestUuid);

export const AuthProviderComponent: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;

    const restore = async () => {
      let sessionUser: AuthUser | null = null;
      try {
        const { data } = await supabase.auth.getSession();
        const user = data.session?.user;
        sessionUser = user
          ? {
              id: user.id,
              email: user.email,
              name: typeof user.user_metadata?.full_name === 'string'
                ? user.user_metadata.full_name
                : undefined,
              avatar: typeof user.user_metadata?.avatar_url === 'string'
                ? user.user_metadata.avatar_url
                : null,
              provider: 'google',
            }
          : null;
      } catch (error) {
        console.warn('[AuthContext] Google session restore failed', error);
      }

      if (sessionUser) {
        if (active) {
          setUser(sessionUser);
        }
        if (active) {
          setInitializing(false);
        }
        return;
      }

      try {
        const guestId = await guestIdentityStore.get();
        if (active && guestId) {
          setUser({ id: guestId, name: '게스트', provider: 'guest' });
        }
      } catch (error) {
        console.warn('[AuthContext] Guest restore failed', error);
      } finally {
        if (active) {
          setInitializing(false);
        }
      }
    };

    restore();
    return () => {
      active = false;
    };
  }, []);

  const clearAuthData = () => {
    // 프리미엄 상태 초기화
    SyncService._isPremium = null;
    SyncService._lastCheck = 0;
    AsyncStorage.removeItem('premium_status_cache').catch(() => { });
    AppStorage.setPreference('is_premium', 'false').catch(() => { });
    AppStorage.setPreference('premium_until', '').catch(() => { });

    // 로그인 정보 및 토큰 초기화
    AppStorage.setPreference('last_login_email', '').catch(() => { });
    guestIdentityStore.clear().catch(() => { });
    SecureStore.deleteItemAsync('google_refresh_token').catch(() => { });
    SecureStore.deleteItemAsync('google_id_token').catch(() => { });
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      signIn: (nextUser) => {
        setUser(nextUser);
        setInitializing(false);
      },
      enterGuest: async (name = '게스트') => {
        const guestId = await guestIdentityStore.getOrCreate();
        const guestUser: AuthUser = { id: guestId, name, provider: 'guest' };
        setUser(guestUser);
        setInitializing(false);
        return guestUser;
      },
      signOut: () => {
        setUser(null);
        clearAuthData();
        supabase.auth.signOut().catch(() => { });
        firebase.firebaseSignOut().catch(() => { });
      },
    }),
    [initializing, user]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuthContext = (): AuthContextValue => {
  const value = useContext(AuthContext);
  if (!value) {
    throw new Error('useAuthContext must be used within AuthProviderComponent');
  }
  return value;
};
