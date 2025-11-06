import { create } from 'zustand';
import { WordState } from './types';
import { WordData } from '@application/api/types';
import { getKstDateString } from '@shared/utils/date';
import { getTodayWords, getWordsByDate } from '@application/services/Word/dailyRecommendationService';

interface WordStore extends WordState {
  // Actions
  fetchTodayWord: () => Promise<void>;
  fetchWordByDate: (dateStr: string) => Promise<void>;
  setTodayWord: (word: WordData | null) => void;
  setError: (error: string | null) => void;
  clearError: () => void;
  refresh: () => Promise<void>;
}

export const useWordStore = create<WordStore>((set, get) => ({
  // Initial state
  todayWord: null,
  isLoading: false,
  error: null,
  lastFetched: null,

  // Actions
  setTodayWord: (todayWord: WordData | null) => {
    set({ todayWord });
  },

  setError: (error: string | null) => {
    set({ error, isLoading: false });
  },

  clearError: () => {
    set({ error: null });
  },

  fetchTodayWord: async () => {
    const today = getKstDateString();
    console.log('📅 [WordStore] Fetching word for:', today);
    set({ isLoading: true, error: null });

    try {
      // ✅ 로컬 DB에서 오늘의 추천 단어 가져오기
      const words = await getTodayWords();
      console.log(`✅ [WordStore] Got ${words.length} words`);
      
      if (words.length > 0) {
        // 첫 번째 단어를 오늘의 단어로 표시
        const firstWord = words[0];
        const todayWord: WordData = {
          date: today,
          word: firstWord.word,
          pos: firstWord.pos,  // ✅ 품사 전달
          glossShort: firstWord.glossShort,
          meanings: firstWord.meanings || [],  // ✅ 한글 의미
          examples: firstWord.examples || [],  // ✅ 예문 전달
          ipa: firstWord.ipa,  // ✅ 발음 기호 전달
          url: undefined,
          source: 'custom',
          updatedAt: undefined,
        };
        
        set({ 
          todayWord, 
          isLoading: false, 
          error: null,
          lastFetched: null,
        });
      } else {
        set({ 
          todayWord: null, 
          isLoading: false, 
          error: '오늘의 단어를 생성할 수 없습니다',
        });
      }
    } catch (e: any) {
      console.error('❌ [WordStore] fetchTodayWord failed:', e);
      set({
        todayWord: null,
        isLoading: false,
        error: e.message || '단어를 불러오는 중 오류가 발생했습니다',
      });
    }
  },

  fetchWordByDate: async (dateStr: string) => {
    console.log('📅 [WordStore] Fetching word for date:', dateStr);
    set({ isLoading: true, error: null });

    try {
      const words = await getWordsByDate(dateStr);
      console.log(`✅ [WordStore] Got ${words.length} words for ${dateStr}`);
      
      if (words.length > 0) {
        const firstWord = words[0];
        const wordData: WordData = {
          date: dateStr,
          word: firstWord.word,
          pos: firstWord.pos,
          glossShort: firstWord.glossShort,
          meanings: firstWord.meanings || [],
          examples: firstWord.examples || [],
          ipa: firstWord.ipa,
          url: undefined,
          source: 'custom',
          updatedAt: undefined,
        };
        
        set({ 
          todayWord: wordData, 
          isLoading: false, 
          error: null,
          lastFetched: null,
        });
      } else {
        set({ 
          todayWord: null, 
          isLoading: false, 
          error: '해당 날짜의 단어가 없습니다',
        });
      }
    } catch (e: any) {
      console.error('❌ [WordStore] fetchWordByDate failed:', e);
      set({
        todayWord: null,
        isLoading: false,
        error: e.message || '단어를 불러오는 중 오류가 발생했습니다',
      });
    }
  },

  refresh: async () => {
    console.log('🔄 [WordStore] Refreshing...');
    await get().fetchTodayWord();
  },
}));
