import React, { createContext, useContext, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { AppStorage } from '../../infrastructure/storage/appStorage';
import { SyncService } from '../../infrastructure/sync/SyncService';
import { firebase } from '@packages/lib';
import { supabase } from '../../infrastructure/supabase/supabase';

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
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProviderComponent: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [initializing, setInitializing] = useState(false);

  const clearAuthData = () => {
    // 프리미엄 상태 초기화
    SyncService._isPremium = null;
    SyncService._lastCheck = 0;
    AsyncStorage.removeItem('premium_status_cache').catch(() => { });
    AppStorage.setPreference('is_premium', 'false').catch(() => { });
    AppStorage.setPreference('premium_until', '').catch(() => { });

    // 로그인 정보 및 토큰 초기화
    AppStorage.setPreference('google_refresh_token', '').catch(() => { });
    AppStorage.setPreference('last_login_email', '').catch(() => { });
    AppStorage.setPreference('google_id_token', '').catch(() => { });
  };

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      initializing,
      signIn: (nextUser) => {
        setUser(nextUser);
        setInitializing(false);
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
