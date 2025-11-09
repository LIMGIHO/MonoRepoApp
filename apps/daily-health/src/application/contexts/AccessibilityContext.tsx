import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import type { AccessibilitySettings, TextScale } from '../../domain/entities/accessibility';
import { defaultAccessibilitySettings } from '../../domain/entities/accessibility';
import { AppStorage } from '../../infrastructure/storage/appStorage';

type AccessibilityContextValue = {
  settings: AccessibilitySettings;
  loading: boolean;
  updateSettings: (patch: Partial<AccessibilitySettings>) => void;
  setTextScale: (scale: TextScale) => void;
};

const AccessibilityContext = createContext<AccessibilityContextValue | undefined>(undefined);

export const AccessibilityProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [settings, setSettings] = useState<AccessibilitySettings>(defaultAccessibilitySettings);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    AppStorage.init();
    AppStorage.getAccessibility()
      .then((stored) => {
        if (stored) {
          setSettings(stored);
        }
      })
      .finally(() => setLoading(false));
  }, []);

  const persist = useCallback((next: AccessibilitySettings) => {
    AppStorage.saveAccessibility(next).catch(console.error);
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<AccessibilitySettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        persist(next);
        return next;
      });
    },
    [persist]
  );

  const setTextScale = useCallback(
    (scale: TextScale) => {
      updateSettings({ textScale: scale });
    },
    [updateSettings]
  );

  const value = useMemo<AccessibilityContextValue>(
    () => ({
      settings,
      loading,
      updateSettings,
      setTextScale,
    }),
    [loading, setTextScale, settings, updateSettings]
  );

  return <AccessibilityContext.Provider value={value}>{children}</AccessibilityContext.Provider>;
};

export const useAccessibilityContext = (): AccessibilityContextValue => {
  const ctx = useContext(AccessibilityContext);
  if (!ctx) {
    throw new Error('useAccessibilityContext must be used within AccessibilityProvider');
  }
  return ctx;
};
