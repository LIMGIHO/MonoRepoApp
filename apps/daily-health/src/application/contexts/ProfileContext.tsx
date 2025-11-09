import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { BodyProfile } from '../../domain/entities/profile';
import { createEmptyProfile } from '../../domain/entities/profile';
import { AppStorage } from '../../infrastructure/storage/appStorage';

type ProfileContextValue = {
  profile: BodyProfile;
  loading: boolean;
  updateProfile: (patch: Partial<BodyProfile>) => void;
  resetProfile: () => void;
};

const ProfileContext = createContext<ProfileContextValue | undefined>(undefined);

export const ProfileProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [profile, setProfile] = useState<BodyProfile>(createEmptyProfile());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AppStorage.init();
    AppStorage.getProfile()
      .then((stored) => {
        if (stored) {
          setProfile(stored);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const updateProfile = useCallback((patch: Partial<BodyProfile>) => {
    setProfile((prev) => {
      const next = {
        ...prev,
        ...patch,
        updatedAt: Date.now(),
      };
      AppStorage.saveProfile(next).catch(console.error);
      return next;
    });
  }, []);

  const resetProfile = useCallback(() => {
    const empty = createEmptyProfile();
    setProfile(empty);
    AppStorage.saveProfile(empty).catch(console.error);
  }, []);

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
