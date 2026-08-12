import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

import { StartModeStore, type StartMode } from '../services/startModeStore';
import { AppStorage } from '../../infrastructure/storage/appStorage';

type StartModeContextValue = {
  mode: StartMode | null;
  initializing: boolean;
  selectMode: (mode: StartMode) => Promise<void>;
};

const StartModeContext = createContext<StartModeContextValue | undefined>(undefined);
const startModeStore = new StartModeStore(AppStorage);

export const StartModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mode, setMode] = useState<StartMode | null>(null);
  const [initializing, setInitializing] = useState(true);

  useEffect(() => {
    let active = true;

    startModeStore.get()
      .then((storedMode) => {
        if (active) {
          setMode(storedMode);
        }
      })
      .catch(() => {
        if (active) {
          setMode(null);
        }
      })
      .finally(() => {
        if (active) {
          setInitializing(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  const value = useMemo<StartModeContextValue>(
    () => ({
      mode,
      initializing,
      selectMode: async (nextMode) => {
        await startModeStore.set(nextMode);
        setMode(nextMode);
      },
    }),
    [initializing, mode],
  );

  return <StartModeContext.Provider value={value}>{children}</StartModeContext.Provider>;
};

export const useStartModeContext = (): StartModeContextValue => {
  const value = useContext(StartModeContext);
  if (!value) {
    throw new Error('useStartModeContext must be used within StartModeProvider');
  }
  return value;
};
