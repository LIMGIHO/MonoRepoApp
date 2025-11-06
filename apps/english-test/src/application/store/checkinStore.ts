import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CheckinState } from './types';
import { getKstDateString, addDays, getDaysDifference } from '@shared/utils/date';

interface CheckinStore extends CheckinState {
  // Actions
  checkIn: (date?: string) => boolean;
  isCheckedIn: (date: string) => boolean;
  getStreakInfo: () => { current: number; best: number; size: number };
  resetStreak: () => void;
  // 서버 동기화용 (추후 구현)
  syncWithServer: () => Promise<void>;
}

export const useCheckinStore = create<CheckinStore>()(
  persist(
    (set, get) => ({
      // Initial state
      checkedDates: new Set<string>(),
      streak: 0,
      totalDays: 0,
      lastCheckin: null,

      // Actions
      checkIn: () => {
        const today = getKstDateString();
        const { checkedDates } = get();

        if (checkedDates.has(today)) {
          return false; // 이미 오늘 체크됨
        }

        const newChecked = new Set(checkedDates);
        newChecked.add(today);

        set({
          checkedDates: newChecked,
          lastCheckin: today,
          // 유지는 하되 의미 없음(호환용): UI는 getStreakInfo/size 사용
          streak: 0,
          totalDays: 0,
        });
        return true;
      },

      isCheckedIn: (date: string) => {
        return get().checkedDates.has(date);
      },

      getStreakInfo: () => {
        const { checkedDates } = get();
        const today = getKstDateString();

        // Set -> 정렬된 배열
        const dates = Array.from(checkedDates).sort();

        // 최장 연속 구간(best)
        let best = 0;
        let run = 0;
        for (let i = 0; i < dates.length; i++) {
          if (i === 0) {
            run = 1;
          } else {
            const prev = dates[i - 1];
            const cur  = dates[i];
            run = (getDaysDifference(prev, cur) === 1) ? run + 1 : 1;
          }
          if (run > best) best = run;
        }

        // 현재 streak: 오늘 또는 어제까지 끊기지 않은 길이
        let current = 0;
        const yesterday = addDays(today, -1);
        const anchor = checkedDates.has(today)
          ? today
          : (checkedDates.has(yesterday) ? yesterday : null);

        if (anchor) {
          let d = anchor;
          while (checkedDates.has(d)) {
            current += 1;
            d = addDays(d, -1);
          }
        }

        const size = get().checkedDates.size;
        return { current, best, size };
      },
      resetStreak: () => {
        set({
          checkedDates: new Set<string>(),
          streak: 0,
          totalDays: 0,
          lastCheckin: null,
        });
      },

      syncWithServer: async () => {
        // TODO: 서버와 체크인 데이터 동기화
        // 현재는 로컬 전용으로 구현
        console.log('Server sync not implemented yet');
      },
    }),
    {
      name: 'checkin-storage',
      storage: createJSONStorage(() => AsyncStorage),
      // Set을 배열로 변환하여 저장
      partialize: (state) => ({
        checkedDates: Array.from(state.checkedDates),
        streak: state.streak,
        totalDays: state.totalDays,
        lastCheckin: state.lastCheckin,
      }),
      // 배열을 Set으로 복원
      onRehydrateStorage: () => (state) => {
        if (state && Array.isArray((state as any).checkedDates)) {
          state.checkedDates = new Set((state as any).checkedDates);
        }
      },
    }
  )
);
