import { api } from '@application/api';
import { WordData } from '@application/api/types';
import { getDateRange, getDaysDifference, getDateRangeFromToday, getKstDateString } from '@shared/utils/date';
import {
  getDailyRecommendation,
  getWordStudyStatsBetween,
  getRecommendationStatsBetween,
  getCompletedDatesBetween,
  RecommendationStats,
  getEarliestStudyDate,
} from '@infrastructure/db/userDb';
import { getWordDetails } from './dailyRecommendationService';

export interface QuizWordFetchResult {
  words: WordData[];
  weights: Record<string, number>;
  fromCache: boolean;
  errorMessage?: string;
  recommendationStats?: RecommendationStats;
  quizStats: {
    totalWords: number;
    uniqueWords: number;
    learnedUniqueWords: number;
    daysWithCompletion: number;
  };
}

export async function getWordsRangeWithFallback(
  startDate: string,
  endDate: string
): Promise<QuizWordFetchResult> {
  let allWords: WordData[] = [];
  let fromCache = false;
  let errorMessage: string | undefined;

  try {
    allWords = await api.getWordsRange({ start: startDate, end: endDate });
  } catch (error) {
    console.warn('⚠️ [Quiz] Remote fetch failed, falling back to cache:', error);
    fromCache = true;
    errorMessage = '오프라인 모드: 로컬에 저장된 단어로 퀴즈를 구성합니다.';
    allWords = await loadLocalWordsRange(startDate, endDate);
  }

  if (allWords.length === 0) {
    const localWords = await loadLocalWordsRange(startDate, endDate);
    if (localWords.length > 0) {
      allWords = localWords;
      if (!fromCache) {
        fromCache = true;
        errorMessage = '최근 학습 데이터로 퀴즈를 구성했어요.';
      }
    }
  }

  const localRecommendationStats = await getRecommendationStatsBetween(startDate, endDate);
  const completedDates = new Set(await getCompletedDatesBetween(startDate, endDate));

  const quizWords = filterWordsByCompletion(allWords, completedDates);
  const studiedStats = await getWordStudyStatsBetween(startDate, endDate);
  const weights = await buildWordWeights(startDate, endDate, quizWords);

  const recommendationStats = normalizeRecommendationStats(
    localRecommendationStats,
    allWords
  );

  const uniqueWords = new Set(quizWords.map(w => w.word));
  const quizStats = {
    totalWords: quizWords.length,
    uniqueWords: uniqueWords.size,
    learnedUniqueWords: studiedStats.length,
    daysWithCompletion: new Set(
      quizWords
        .map(w => w.date)
        .filter((date): date is string => typeof date === 'string')
    ).size,
  };

  return {
    words: quizWords,
    weights,
    fromCache,
    errorMessage,
    recommendationStats,
    quizStats,
  };
}

function filterWordsByCompletion(
  words: WordData[],
  completedDates: Set<string>
): WordData[] {
  if (completedDates.size === 0) {
    return [];
  }

  return words.filter(word => {
    if (!word.date) {
      return false;
    }
    return completedDates.has(word.date);
  });
}

function normalizeRecommendationStats(
  stats: RecommendationStats,
  words: WordData[]
): RecommendationStats {
  if (stats.daysWithRecommendations > 0) {
    return stats;
  }

  const unique = new Set<string>();
  const days = new Set<string>();

  for (const word of words) {
    unique.add(word.word);
    if (word.date) {
      days.add(word.date);
    }
  }

  return {
    totalWords: words.length,
    uniqueWords: unique.size,
    daysWithRecommendations: days.size,
  };
}

async function loadLocalWordsRange(startDate: string, endDate: string): Promise<WordData[]> {
  const dateList = getDateRange(startDate, endDate);
  const uniqueWords = new Set<string>();
  const dateWordMap = new Map<string, string[]>();

  for (const date of dateList) {
    const rec = await getDailyRecommendation(date);
    if (!rec) continue;

    try {
      const words = JSON.parse(rec.words) as string[];
      if (Array.isArray(words) && words.length > 0) {
        dateWordMap.set(date, words);
        words.forEach(word => uniqueWords.add(word));
      }
    } catch (error) {
      console.warn(`⚠️ [Quiz] Invalid recommendation payload for ${date}:`, error);
    }
  }

  if (uniqueWords.size === 0) {
    return [];
  }

  const details = await getWordDetails(Array.from(uniqueWords));
  const detailMap = new Map(details.map(detail => [detail.word, detail]));
  const results: WordData[] = [];

  for (const date of dateList) {
    const words = dateWordMap.get(date);
    if (!words) continue;

    for (const word of words) {
      const detail = detailMap.get(word);
      if (!detail || !detail.glossShort) {
        continue;
      }

      results.push({
        date,
        word: detail.word,
        pos: detail.pos,
        glossShort: detail.glossShort,
        meanings: detail.meanings,
        examples: detail.examples,
        ipa: detail.ipa,
        source: 'custom',
      });
    }
  }

  return results;
}

async function buildWordWeights(
  startDate: string,
  endDate: string,
  words: WordData[]
): Promise<Record<string, number>> {
  if (words.length === 0) {
    return {};
  }

  const stats = await getWordStudyStatsBetween(startDate, endDate);
  const statMap = new Map(stats.map(stat => [stat.word, stat]));
  const weights: Record<string, number> = {};
  const today = endDate;

  for (const word of words) {
    const stat = statMap.get(word.word);
    let weight = 10;

    if (stat) {
      weight = 120;
      if (stat.lastStudiedAt) {
        const diff = Math.max(0, getDaysDifference(stat.lastStudiedAt, today));
        weight += Math.max(0, 40 - diff);
      }
      weight += Math.min(stat.studyCount * 5, 30);
    } else {
      const diff = Math.max(0, getDaysDifference(word.date, endDate));
      weight = 60 - Math.min(diff, 40);
    }

    if (!word.glossShort) {
      weight = 0; // 정의가 없으면 퀴즈 생성에서 제외
    }

    const previous = weights[word.word] ?? 0;
    weights[word.word] = Math.max(previous, weight);
  }

  return weights;
}

export async function getDefaultQuizRange(period: 'week' | 'month' | 'year' | 'all'): Promise<{
  start: string;
  end: string;
  dates: string[];
}> {
  if (period === 'all') {
    const today = getKstDateString();
    const earliest = await getEarliestStudyDate();
    const start = earliest ?? today;
    const dates = getDateRange(start, today);
    return { start, end: today, dates };
  }
  return getDateRangeFromToday(period);
}
