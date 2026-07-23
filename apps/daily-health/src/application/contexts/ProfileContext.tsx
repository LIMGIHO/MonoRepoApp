import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { BodyProfile } from '../../domain/entities/profile';
import { createEmptyProfile, hydrateBodyProfile } from '../../domain/entities/profile';
import { AppStorage } from '../../infrastructure/storage/appStorage';
import { useAuthContext } from './AuthContext';

type ProfileContextValue = {
  profile: BodyProfile;
  loading: boolean;
  updateProfile: (patch: Partial<BodyProfile>) => void;
  resetProfile: () => void;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthContext();
  const userId = user?.id ?? 'local';
  const [profile, setProfile] = useState<BodyProfile>(createEmptyProfile());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AppStorage.init();
    AppStorage.getProfile(userId)
      .then((stored) => {
        if (stored) {
          setProfile(hydrateBodyProfile(stored));
        }
      })
      .finally(() => setLoading(false));
  }, [userId]);

  const updateProfile = useCallback((patch: Partial<BodyProfile>) => {
    setProfile((prev) => {
      const next = {
        ...prev,
        ...patch,
        updatedAt: Date.now(),
      };
      AppStorage.saveProfile(next, userId).catch(console.error);
      return next;
    });
  }, [userId]);

  const resetProfile = useCallback(() => {
    const empty = createEmptyProfile();
    setProfile(empty);
    AppStorage.saveProfile(empty, userId).catch(console.error);
  }, [userId]);

  const value = useMemo<ProfileContextValue>(
    () => ({
      profile,
      loading,
      updateProfile,
      resetProfile,
    }),
    [loading, profile, resetProfile, updateProfile]
  );

  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
};

export const useProfileContext = (): ProfileContextValue => {
  const ctx = useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useProfileContext must be used within ProfileProvider');
  }
  return ctx;
};
