import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getKstDateString } from '@shared/utils/date';
import { completeDailyStudy } from '@application/services/Word/learningService';
import { isDateCompleted } from '@infrastructure/db/userDb';

interface DailyProgressState {
  // 오늘 학습 완료 여부
  completedToday: boolean;
  lastCompletedDate: string | null;
  
  // 학습 완료한 단어들
  completedWords: string[];
  
  // 현재 보고 있는 날짜 (날짜 네비게이션용)
  currentViewDate: string;
  isCurrentDateCompleted: boolean;
}

interface DailyProgressStore extends DailyProgressState {
  // Actions
  completeStudy: (words: string[], studyDate: string) => Promise<void>;
  isCompletedToday: () => boolean;
  checkDateCompletion: (date: string) => Promise<void>;
  setCurrentViewDate: (date: string) => void;
  reset: () => void;
}

export const useDailyProgressStore = create<DailyProgressStore>()(
  persist(
    (set, get) => ({
      // Initial state
      completedToday: false,
      lastCompletedDate: null,
      completedWords: [],
      currentViewDate: getKstDateString(),
      isCurrentDateCompleted: false,

      // Actions
      completeStudy: async (words: string[], studyDate: string) => {
        // 해당 날짜에 이미 완료했는지 DB 확인
        const alreadyCompleted = await isDateCompleted(studyDate);
        if (alreadyCompleted) {
          console.warn(`⚠️ [DailyProgress] Already completed for ${studyDate}`);
          return;
        }
        
        try {
          // 학습 완료 처리 (DB 저장, score 증가)
          await completeDailyStudy(words, studyDate);
          
          const today = getKstDateString();
          
          // 상태 업데이트
          set({
            completedToday: studyDate === today,
            lastCompletedDate: studyDate === today ? today : get().lastCompletedDate,
            completedWords: words,
            isCurrentDateCompleted: true,
          });
          
          console.log(`✅ [DailyProgress] Study completed for ${studyDate}`);
        } catch (error) {
          console.error('❌ [DailyProgress] Failed to complete study:', error);
          throw error;
        }
      },

      isCompletedToday: () => {
        const { lastCompletedDate } = get();
        const today = getKstDateString();
        return lastCompletedDate === today;
      },

      checkDateCompletion: async (date: string) => {
        const completed = await isDateCompleted(date);
        set({
          currentViewDate: date,
          isCurrentDateCompleted: completed,
        });
        console.log(`📅 [DailyProgress] Date ${date} completion: ${completed}`);
      },

      setCurrentViewDate: (date: string) => {
        set({ currentViewDate: date });
      },

      reset: () => {
        set({
          completedToday: false,
          lastCompletedDate: null,
          completedWords: [],
          currentViewDate: getKstDateString(),
          isCurrentDateCompleted: false,
        });
      },
    }),
    {
      name: 'daily-progress-storage',
      storage: createJSONStorage(() => AsyncStorage),
    }
  )
);
