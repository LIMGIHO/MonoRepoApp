import { create } from 'zustand';
import {
  QuizQuestion,
  QuizResult,
  QuizDifficulty,
  generateQuizForDifficulty,
  QuizGenerator,
} from '@application/services/Quiz/quizGenerator';
export type { QuizDifficulty } from '@application/services/Quiz/quizGenerator';
import { WordData } from '@application/api/types';
import {
  getWordsRangeWithFallback,
  getDefaultQuizRange,
  QuizWordFetchResult,
} from '@application/services/Word/quizWordService';

export type QuizStep = 'setup' | 'quiz' | 'result';
export type QuizPeriod = 'week' | 'month' | 'year' | 'all';
export const PERIOD_CONFIG: Record<QuizPeriod, { minUnique: number; questionCount: number }> = {
  week: { minUnique: 5, questionCount: 5 },
  month: { minUnique: 10, questionCount: 10 },
  year: { minUnique: 15, questionCount: 15 },
  all: { minUnique: 30, questionCount: 30 },
};

interface PeriodDataCache extends QuizWordFetchResult {
  rangeStart: string;
  rangeEnd: string;
}

interface PeriodSummary {
  availableWordCount: number;
  availableUniqueWordCount: number;
  questionWordCount: number;
  recommendedWordCount: number;
  recommendedUniqueWordCount: number;
  daysWithRecommendations: number;
  completedDays: number;
  expectedQuestionCount: number;
  fromCache: boolean;
  lastUpdatedAt: number;
}

interface QuizState {
  step: QuizStep;
  selectedPeriod: QuizPeriod | null;
  difficulty: QuizDifficulty;
  questions: QuizQuestion[];
  answers: Record<string, string>;
  results: Array<QuizResult & { wordData?: WordData }>;
  currentQuestionIndex: number;
  score: number;
  percentage: number;
  isLoading: boolean;
  error: string | null;
  infoMessage: string | null;
  fromCache: boolean;
  periodSummaries: Partial<Record<QuizPeriod, PeriodSummary>>;
  periodCache: Partial<Record<QuizPeriod, PeriodDataCache>>;
  setSelectedPeriod: (period: QuizPeriod | null) => void;
  loadPeriodSummary: (period: QuizPeriod | null, force?: boolean) => Promise<void>;
  startQuiz: () => Promise<void>;
  setDifficulty: (difficulty: QuizDifficulty) => void;
  selectAnswer: (questionId: string, answer: string) => void;
  goNext: () => void;
  goPrevious: () => void;
  finishQuiz: () => void;
  resetQuiz: () => void;
  clearError: () => void;
}

function toUniqueWordList(words: WordData[]): WordData[] {
  const map = new Map<string, WordData>();
  for (const word of words) {
    if (!word.glossShort) continue;
    if (!map.has(word.word)) {
      map.set(word.word, word);
    }
  }
  return Array.from(map.values());
}

export const useQuizStore = create<QuizState>((set, get) => {
  const buildQuizFromCache = (cache: PeriodDataCache, period: QuizPeriod) => {
    const uniqueWords = toUniqueWordList(cache.words);
    if (uniqueWords.length === 0) {
      set({ error: '이 기간에 사용할 수 있는 단어가 없습니다.' });
      return;
    }

    const config = PERIOD_CONFIG[period];
    const questionCount = Math.min(config.questionCount, uniqueWords.length);
    const questions = generateQuizForDifficulty(
      uniqueWords,
      questionCount,
      get().difficulty,
      {
        weights: cache.weights,
      }
    );

    if (questions.length === 0) {
      set({ error: '퀴즈를 생성할 수 없습니다.' });
      return;
    }

    set({
      questions,
      currentQuestionIndex: 0,
      answers: {},
      results: [],
      step: 'quiz',
      isLoading: false,
      error: null,
      fromCache: cache.fromCache,
    });
  };

  return {
    step: 'setup',
    selectedPeriod: null,
    difficulty: 'standard',
    questions: [],
    answers: {},
    results: [],
    currentQuestionIndex: 0,
    score: 0,
    percentage: 0,
    isLoading: false,
    error: null,
    infoMessage: null,
    fromCache: false,
    periodSummaries: {},
    periodCache: {},

    setSelectedPeriod: (period) => {
      set({ selectedPeriod: period });
    },

    setDifficulty: (difficulty) => {
      set({ difficulty });
    },

    loadPeriodSummary: async (period, force = false) => {
      if (!period) {
        return;
      }
      const state = get();
      const existing = state.periodSummaries[period];
      const now = Date.now();
      const shouldUseCache =
        !force &&
        existing &&
        now - existing.lastUpdatedAt < 60 * 1000;
      if (shouldUseCache) {
        return;
      }

      const range = await getDefaultQuizRange(period);
      set({ isLoading: true, error: null });

      try {
        const fetched = await getWordsRangeWithFallback(range.start, range.end);
        const recommendationStats = fetched.recommendationStats;
        const quizStats = fetched.quizStats;
        const config = PERIOD_CONFIG[period];
        const summary: PeriodSummary = {
          availableWordCount: quizStats.totalWords,
          availableUniqueWordCount: quizStats.learnedUniqueWords,
          questionWordCount: Math.min(quizStats.learnedUniqueWords, config.questionCount),
          recommendedWordCount: recommendationStats?.totalWords ?? quizStats.totalWords,
          recommendedUniqueWordCount: recommendationStats?.uniqueWords ?? quizStats.learnedUniqueWords,
          daysWithRecommendations: recommendationStats?.daysWithRecommendations ?? 0,
          completedDays: quizStats.daysWithCompletion,
          expectedQuestionCount: Math.min(config.questionCount, quizStats.learnedUniqueWords),
          fromCache: fetched.fromCache,
          lastUpdatedAt: Date.now(),
        };

        set((prev) => ({
          periodSummaries: { ...prev.periodSummaries, [period]: summary },
          periodCache: {
            ...prev.periodCache,
            [period]: {
              ...fetched,
              rangeStart: range.start,
              rangeEnd: range.end,
            },
          },
          infoMessage: fetched.errorMessage ?? prev.infoMessage,
        }));

        if (
          get().selectedPeriod === period &&
          summary.availableUniqueWordCount < config.minUnique
        ) {
          set({ selectedPeriod: null });
        }
      } catch (error) {
        console.error('[Quiz] Failed to load period summary:', error);
        set({ error: '퀴즈 데이터를 준비하는 중 문제가 발생했습니다.' });
      } finally {
        set({ isLoading: false });
      }
    },

    startQuiz: async () => {
      const { selectedPeriod, periodCache } = get();
      if (!selectedPeriod) {
        set({ error: '시험 범위를 먼저 선택해주세요.' });
        return;
      }
      const cached = periodCache[selectedPeriod];

      if (cached) {
        set({ infoMessage: cached.errorMessage ?? null });
        buildQuizFromCache(cached, selectedPeriod);
        return;
      }

      await get().loadPeriodSummary(selectedPeriod, true);
      const refreshed = get().periodCache[selectedPeriod];
      if (!refreshed) {
        set({ error: '퀴즈를 생성할 데이터를 찾을 수 없습니다.' });
        return;
      }
      set({ infoMessage: refreshed.errorMessage ?? null });
      buildQuizFromCache(refreshed, selectedPeriod);
    },

    selectAnswer: (questionId, answer) => {
      set((state) => ({
        answers: {
          ...state.answers,
          [questionId]: answer,
        },
      }));
    },

    goNext: () => {
      set((state) => {
        if (state.currentQuestionIndex >= state.questions.length - 1) {
          return state;
        }
        return {
          currentQuestionIndex: state.currentQuestionIndex + 1,
        };
      });
    },

    goPrevious: () => {
      set((state) => {
        if (state.currentQuestionIndex <= 0) {
          return state;
        }
        return {
          currentQuestionIndex: state.currentQuestionIndex - 1,
        };
      });
    },

    finishQuiz: () => {
      const { questions, answers } = get();
      const result = QuizGenerator.calculateResults(questions, answers);
      const questionMap = new Map<string, QuizQuestion>();
      questions.forEach((q) => questionMap.set(q.id, q));

      set({
        results: result.results.map((entry) => ({
          ...entry,
          wordData: questionMap.get(entry.questionId)?.sourceWord,
        })),
        score: result.correctCount,
        percentage: result.percentage,
        step: 'result',
      });
    },

    resetQuiz: () => {
      set({
        step: 'setup',
        questions: [],
        answers: {},
        results: [],
        currentQuestionIndex: 0,
        score: 0,
        percentage: 0,
        error: null,
        infoMessage: null,
        fromCache: false,
        selectedPeriod: null,
        difficulty: 'standard',
      });
    },

    clearError: () => set({ error: null }),
  };
});
