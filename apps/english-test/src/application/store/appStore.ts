import { create } from 'zustand';

interface AppState {
  isInitialized: boolean;
  isInitializing: boolean;
  initError: string | null;
  setInitialized: (initialized: boolean) => void;
  setInitializing: (initializing: boolean) => void;
  setInitError: (error: string | null) => void;
}

export const useAppStore = create<AppState>((set) => ({
  isInitialized: false,
  isInitializing: false,
  initError: null,
  setInitialized: (initialized) => set({ isInitialized: initialized }),
  setInitializing: (initializing) => set({ isInitializing: initializing }),
  setInitError: (error) => set({ initError: error }),
}));

