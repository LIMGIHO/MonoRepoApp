import React, { createContext, useContext, useMemo, useState } from 'react';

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
