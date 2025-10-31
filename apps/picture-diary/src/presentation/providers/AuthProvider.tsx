import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
};

type AuthState = {
  user: AuthUser | null;
  accessToken: string | null;
  refreshToken: string | null;
  accessTokenExpiresAt: number | null;
  rememberedUser: AuthUser | null;
  isMock: boolean;
};

type PersistedAuthPayload = {
  refreshToken?: string | null;
  rememberedUser?: AuthUser | null;
};

const STORAGE_KEY = 'pictureDiary.auth';

export type AuthContextValue = AuthState & {
  isAuthenticated: boolean;
  login: (params: {
    user: AuthUser;
    accessToken?: string | null;
    refreshToken?: string | null;
    accessTokenExpiresAt?: number | null;
    isMock?: boolean;
    remember?: boolean;
  }) => void;
  logout: (options?: { forget?: boolean }) => void;
};

export const AuthContext = createContext<AuthContextValue | null>(null);

type Props = {
  children: React.ReactNode;
};

const initialState: AuthState = {
  user: null,
  accessToken: null,
  refreshToken: null,
  accessTokenExpiresAt: null,
  rememberedUser: null,
  isMock: false,
};

const AuthProvider: React.FC<Props> = ({ children }) => {
  const [authState, setAuthState] = useState<AuthState>(() => ({ ...initialState }));

  const persistAuthData = useCallback(async ({ refreshToken, rememberedUser }: PersistedAuthPayload) => {
    try {
      const available = await SecureStore.isAvailableAsync();
      if (!available) {
        return;
      }
      if (!refreshToken && !rememberedUser) {
        await SecureStore.deleteItemAsync(STORAGE_KEY);
      } else {
        await SecureStore.setItemAsync(
          STORAGE_KEY,
          JSON.stringify({
            refreshToken: refreshToken ?? null,
            rememberedUser: rememberedUser ?? null,
          })
        );
      }
    } catch (error) {
      console.warn('[AuthProvider] Failed to persist auth data', error);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;
    (async () => {
      try {
        const available = await SecureStore.isAvailableAsync();
        if (!available) {
          return;
        }
        const stored = await SecureStore.getItemAsync(STORAGE_KEY);
        if (stored && isMounted) {
          const parsed = JSON.parse(stored) as PersistedAuthPayload;
          setAuthState((prev) => ({
            ...prev,
            refreshToken: parsed.refreshToken ?? null,
            rememberedUser: parsed.rememberedUser ?? null,
          }));
        }
      } catch (error) {
        console.warn('[AuthProvider] Failed to restore auth data', error);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, []);

  const login = useCallback<AuthContextValue['login']>(
    ({
      user,
      accessToken = null,
      refreshToken,
      accessTokenExpiresAt = null,
      isMock = false,
      remember = true,
    }) => {
      setAuthState((prev) => {
        const nextRefreshToken = remember ? refreshToken ?? prev.refreshToken : null;
        const nextRememberedUser = remember ? user : null;
        const nextState: AuthState = {
          user,
          accessToken,
          refreshToken: nextRefreshToken,
          accessTokenExpiresAt,
          rememberedUser: nextRememberedUser,
          isMock,
        };
        void persistAuthData({
          refreshToken: nextRefreshToken,
          rememberedUser: nextRememberedUser,
        });
        return nextState;
      });
    },
    [persistAuthData]
  );

  const logout = useCallback<AuthContextValue['logout']>(
    (options) => {
      setAuthState((prev) => {
        const shouldForget = options?.forget ?? false;
        const nextRefreshToken = shouldForget ? null : prev.refreshToken;
        const nextRememberedUser = shouldForget ? null : prev.user ?? prev.rememberedUser;
        const nextState: AuthState = {
          user: null,
          accessToken: null,
          refreshToken: nextRefreshToken,
          accessTokenExpiresAt: null,
          rememberedUser: nextRememberedUser,
          isMock: false,
        };
        void persistAuthData({
          refreshToken: nextRefreshToken,
          rememberedUser: nextRememberedUser,
        });
        return nextState;
      });
    },
    [persistAuthData]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user: authState.user,
      accessToken: authState.accessToken,
      refreshToken: authState.refreshToken,
      accessTokenExpiresAt: authState.accessTokenExpiresAt,
      rememberedUser: authState.rememberedUser,
      isMock: authState.isMock,
      isAuthenticated: Boolean(authState.user),
      login,
      logout,
    }),
    [authState, login, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export default AuthProvider;
