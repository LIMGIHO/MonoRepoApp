import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { RewardState } from './types';
import { api, RewardToken } from '@application/api';

interface RewardStore extends RewardState {
  // Actions
  claimReward: (turnstileToken: string) => Promise<boolean>;
  clearToken: () => void;
  isTokenValid: () => boolean;
  getRemainingQuota: () => number;
  useQuota: (amount: number) => boolean;
}

export const useRewardStore = create<RewardStore>()(
  persist(
    (set, get) => ({
      // Initial state
      token: null,
      quota: 0,
      expiresAt: null,
      isLoading: false,

      // Actions
      claimReward: async (turnstileToken: string) => {
        set({ isLoading: true });

        try {
          const rewardToken = await api.claimReward({ turnstileToken });
          
          set({
            token: rewardToken.token,
            quota: rewardToken.quota,
            expiresAt: rewardToken.exp * 1000, // seconds to milliseconds
            isLoading: false,
          });

          return true;
        } catch (error) {
          console.error('Failed to claim reward:', error);
          set({ isLoading: false });
          return false;
        }
      },

      clearToken: () => {
        set({
          token: null,
          quota: 0,
          expiresAt: null,
        });
      },

      isTokenValid: () => {
        const { token, expiresAt } = get();
        
        if (!token || !expiresAt) {
          return false;
        }

        return Date.now() < expiresAt;
      },

      getRemainingQuota: () => {
        const { quota, isTokenValid } = get();
        
        if (!isTokenValid()) {
          return 0;
        }

        return Math.max(0, quota);
      },

      useQuota: (amount: number) => {
        const { quota, isTokenValid } = get();
        
        if (!isTokenValid() || quota < amount) {
          return false;
        }

        set({ quota: quota - amount });
        return true;
      },
    }),
    {
      name: 'reward-storage',
      storage: createJSONStorage(() => AsyncStorage),
      // 만료된 토큰은 자동으로 제거
      onRehydrateStorage: () => (state) => {
        if (state && state.expiresAt && Date.now() >= state.expiresAt) {
          state.token = null;
          state.quota = 0;
          state.expiresAt = null;
        }
      },
    }
  )
);
