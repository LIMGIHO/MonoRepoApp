// src/services/dailyRecommendationService.ts
import { getDb } from '@infrastructure/db/db.bootstrap';
import {
  getDailyRecommendation,
  saveDailyRecommendation,
  getUserProfile,
  ensureUserProfile,
  getRecentLearnedWords,
  getTodayDate,
  getRWithOutKoreanMeaningsWords,
} from '@infrastructure/db/userDb';
import { getKstDateString } from '@shared/utils/date';

export interface DailyWord {
  word: string;
  zipf: number;
  is_core: boolean;
  meanings?: string[];  // ✅ 한글 의미 추가
  pos?: string;  // ✅ 품사 추가
  examples?: string[];  // ✅ 영어 예문 추가
  ipa?: string;  // ✅ 발음 기호 추가
  glossShort?: string;  // ✅ 영어 간단 정의
}

type BaseSelectedWord = {
  word: string;
  zipf: number;
  is_core: boolean;
};

export async function getTodayWords(): Promise<DailyWord[]> {
  // const today = getTodayDate();
  const today = getKstDateString();
  return await getWordsByDate(today);
}

export async function getWordsByDate(dateStr: string): Promise<DailyWord[]> {
  console.log('📅 [Daily] Getting words for:', dateStr);
  
  // 1) 캐시 확인
  const cached = await getDailyRecommendation(dateStr);
  if (cached) {
    console.log('💾 [Daily] Using cached recommendations');
    const words = JSON.parse(cached.words) as string[];
    return await enrichWords(words);
  }
  
  // 2) 오늘인 경우에만 생성, 과거 날짜는 생성하지 않음
  const today = getKstDateString();
  if (dateStr !== today) {
    console.log('⚠️ [Daily] No cached data for past date:', dateStr);
    return [];
  }
  
  // 3) 오늘 날짜면 생성
  console.log('🔄 [Daily] Generating new recommendations...');
  const words = await generateDailyWords();
  console.log(`✅ [Daily] Generated ${words.length} words:`, words.map(w => `${w.word}(${w.zipf.toFixed(1)})`));
  
  // 4) 저장
  const profile = await ensureUserProfile();
  await saveDailyRecommendation(dateStr, words.map(w => w.word), profile.score);
  console.log('💾 [Daily] Saved to cache');
  
  return words;
}

/**
 * 이미 생성된 추천 단어를 로컬 캐시에서 불러옵니다.
 * 캐시가 없으면 빈 배열을 반환합니다.
 */
export async function getCachedWordsForDate(dateStr: string): Promise<DailyWord[]> {
  const cached = await getDailyRecommendation(dateStr);
  if (!cached) {
    return [];
  }

  const words = JSON.parse(cached.words) as string[];
  return await enrichWords(words);
}

/**
 * score를 Zipf 점수로 변환
 * 
 * score  → targetZipf  설명
 * -----    ----------  ----
 * 0.0    → 6.0         완전 초보: 가장 자주 쓰이는 단어 (the, is, a)
 * 1.0    → 5.5         초급
 * 2.0    → 5.0         초중급
 * 3.0    → 4.5         중급
 * 4.0    → 4.0         중고급
 * 5.0    → 3.5         고급
 * 6.0    → 3.0         고고급
 * 7.0    → 2.5         전문가: 드물게 쓰이는 어려운 단어
 */
function scoreToZipf(score: number): number {
  // score 범위: 0 ~ 7
  // zipf 범위: 2.5 ~ 6.0
  const maxScore = 7.0;
  const highZipf = 6.0;  // 초보용 (자주 쓰이는 단어)
  const lowZipf = 2.5;   // 고급용 (드물게 쓰이는 단어)
  
  // 선형 변환: score가 높을수록 zipf는 낮아짐
  const zipf = highZipf - (score / maxScore) * (highZipf - lowZipf);
  return Math.max(lowZipf, Math.min(highZipf, zipf));
}

/**
 * 특정 날짜와 사용자 score로 단어를 생성합니다
 * (보상으로 과거 날짜 잠금 해제 시 사용)
 * 
 * @param dateStr - 생성할 날짜 (YYYY-MM-DD)
 * @param userScore - 사용자의 현재 score (0-7)
 * @returns Promise<DailyWord[]>
 */
export async function generateWordsForDate(
  dateStr: string, 
  userScore: number
): Promise<DailyWord[]> {
  console.log(`🔧 [Daily] Generating words for ${dateStr} with score ${userScore.toFixed(1)}`);
  return await generateDailyWordsWithScore(userScore);
}

async function generateDailyWords(): Promise<DailyWord[]> {
  const profile = await ensureUserProfile();
  return await generateDailyWordsWithScore(profile.score);
}

async function generateDailyWordsWithScore(userScore: number): Promise<DailyWord[]> {
  const targetZipf = scoreToZipf(userScore);
  
  // ✅ Zipf 범위: ±0.3 (적당한 범위)
  const zLo = Math.max(1.0, targetZipf - 1.3);
  const zHi = Math.min(7.0, targetZipf + 1.3);
  
  console.log(`🎯 [Daily] User score: ${userScore.toFixed(1)}, Target Zipf: ${targetZipf.toFixed(1)} (range: ${zLo.toFixed(1)}-${zHi.toFixed(1)})`);
  
  const excludeWords = await getRecentLearnedWords(60);
  const excludeClause = excludeWords.length > 0
    ? `AND word NOT IN (${excludeWords.map(() => '?').join(',')})`
    : '';

  const db = getDb();
  
  try {
          
    // 코어 단어 6개
    console.log('🔍 [Daily] Querying core words...');
    const coreWords = await db.getAllAsync(
      `SELECT word, zipf FROM words.words_master
       WHERE (is_ngsl=1 OR is_nawl=1)
         AND zipf BETWEEN ? AND ?
         AND is_stop=0
         ${excludeClause}
         AND word IN (
           SELECT word FROM words.dict_ko WHERE gloss IS NOT NULL
         )
       ORDER BY RANDOM()
       LIMIT 6`,
      [zLo, zHi, ...excludeWords, zLo, zHi]
    ) as Array<{ word: string; zipf: number }>;
    console.log(`✅ [Daily] Found ${coreWords.length} core words`);
    
    // 비코어로 10개 채우기
    const needed = 10 - coreWords.length;
    console.log(`🔍 [Daily] Querying ${needed} non-core words...`);
    
    const nonCoreWords = needed > 0
      ? await db.getAllAsync(
          `SELECT word, zipf FROM words.words_master
           WHERE (is_ngsl=0 AND is_nawl=0)
             AND zipf BETWEEN ? AND ?
             AND is_stop=0
             ${excludeClause}
             AND word IN (
               SELECT word FROM words.dict_ko WHERE gloss IS NOT NULL
             )
           ORDER BY RANDOM()
           LIMIT ?`,
          [zLo, zHi, ...excludeWords, needed]
        ) as Array<{ word: string; zipf: number }>
      : [];
    console.log(`✅ [Daily] Found ${nonCoreWords.length} non-core words`);
    
    const allWords = [
      ...coreWords.map(w => ({ ...w, is_core: true })),
      ...nonCoreWords.map(w => ({ ...w, is_core: false })),
    ];

    if (allWords.length > 0) {
      return await enrichSelectedWords(allWords);
    }

    const moreWords = await db.getAllAsync(
      `SELECT word, zipf FROM words.words_master
       WHERE zipf BETWEEN ? AND ?
         AND is_stop=0
         ${excludeClause}
         AND word IN (
           SELECT word FROM words.dict_ko WHERE gloss IS NOT NULL
         )
       ORDER BY RANDOM()
       LIMIT 10`,
      [zLo, zHi, ...excludeWords]
    ) as Array<{ word: string; zipf: number }>;
    console.log(`✅ [Daily] Found ${moreWords.length} words with wider range`);
    
    if (moreWords.length > 0) {
      return await enrichSelectedWords(
        moreWords.map(w => ({ ...w, is_core: false }))
      );
    }

    return [];

  } catch (error) {
    console.error('❌ [Daily] Query failed:', error);
    throw error;
  }
}

async function enrichWords(words: string[]): Promise<DailyWord[]> {
  if (words.length === 0) return [];
  
  const db = getDb();
  const placeholders = words.map(() => '?').join(',');
  
  try {
    const rows = await db.getAllAsync(
      `SELECT word, zipf, is_ngsl, is_nawl FROM words.words_master WHERE word IN (${placeholders})`,
      words
    ) as Array<{
      word: string;
      zipf: number;
      is_ngsl: number;
      is_nawl: number;
    }>;
    
    // ✅ 한글 의미 + 품사 조회
    const koreanData = new Map<string, { meanings: string[]; pos?: string }>();
    try {
      const koRows = await db.getAllAsync(
        `SELECT distinct word, gloss, pos FROM words.dict_ko 
         WHERE word IN (${placeholders})
         ORDER BY word, sense_id
         LIMIT 100`,
        words
      ) as Array<{ word: string; gloss: string; pos: string }>;
      
      for (const row of koRows) {
        if (!koreanData.has(row.word)) {
          koreanData.set(row.word, { meanings: [], pos: row.pos });
        }
        const data = koreanData.get(row.word)!;
        if (data.meanings.length < 3) {
          data.meanings.push(row.gloss);
        }
      }
      console.log(`✅ [Daily] Loaded Korean data for ${koreanData.size} words`);
    } catch (e) {
      console.warn('⚠️ [Daily] Failed to load Korean data:', e);
    }
    
    // ✅ 영어 예문 조회
    const examplesData = new Map<string, string[]>();
    const definitionData = new Map<string, string>();
    try {
      const enRows = await db.getAllAsync(
        `SELECT word, def, example FROM words.dict_en 
         WHERE word IN (${placeholders})
           AND (
             (def IS NOT NULL AND def != '')
             OR (example IS NOT NULL AND example != '')
           )
         ORDER BY priority ASC, sense_id
         LIMIT 200`,
        words
      ) as Array<{ word: string; def: string | null; example: string | null }>;
      
      for (const row of enRows) {
        if (row.example) {
          if (!examplesData.has(row.word)) {
            examplesData.set(row.word, []);
          }
          const examples = examplesData.get(row.word)!;
          if (examples.length < 2) {
            examplesData.set(row.word, [...examples, row.example]);
          }
        }

        if (row.def && !definitionData.has(row.word)) {
          definitionData.set(row.word, row.def);
        }
      }
      console.log(`✅ [Daily] Loaded examples for ${examplesData.size} words, definitions for ${definitionData.size}`);
    } catch (e) {
      console.warn('⚠️ [Daily] Failed to load examples:', e);
    }
    
    // ✅ 발음 기호 조회
    const ipaData = new Map<string, string>();
    try {
      const pronRows = await db.getAllAsync(
        `SELECT word, ipa FROM words.pron 
         WHERE word IN (${placeholders}) AND ipa IS NOT NULL AND ipa != ''
         LIMIT 100`,
        words
      ) as Array<{ word: string; ipa: string }>;
      
      for (const row of pronRows) {
        if (!ipaData.has(row.word)) {
          ipaData.set(row.word, row.ipa);
        }
      }
      console.log(`✅ [Daily] Loaded pronunciation for ${ipaData.size} words`);
    } catch (e) {
      console.warn('⚠️ [Daily] Failed to load pronunciation:', e);
    }
    
    return rows.map(r => {
      const koData = koreanData.get(r.word);
      return {
        word: r.word,
        zipf: r.zipf,
        is_core: r.is_ngsl === 1 || r.is_nawl === 1,
        meanings: koData?.meanings || [],
        pos: koData?.pos,
        examples: examplesData.get(r.word) || [],
        glossShort: definitionData.get(r.word),
        ipa: ipaData.get(r.word),  // ✅ 발음 기호 추가
      };
    });
  } catch (error) {
    console.error('❌ [Daily] Enrich failed:', error);
    throw error;
  }
}

async function enrichSelectedWords(words: BaseSelectedWord[]): Promise<DailyWord[]> {
  if (words.length === 0) {
    return [];
  }

  const baseMap = new Map(words.map(w => [w.word, w] as const));
  const order = words.map(w => w.word);

  const detailed = await enrichWords(order);
  const detailMap = new Map(detailed.map(w => [w.word, w] as const));

  return order.map(word => {
    const base = baseMap.get(word)!;
    const detail = detailMap.get(word);

    if (!detail) {
      return {
        word: base.word,
        zipf: base.zipf,
        is_core: base.is_core,
        meanings: [],
        examples: [],
      };
    }

    return {
      ...detail,
      zipf: detail.zipf ?? base.zipf,
      is_core: detail.is_core ?? base.is_core,
    };
  });
}

/**
 * 주어진 단어 리스트를 상세 정보와 함께 반환합니다.
 * (외부에서 재사용할 수 있도록 래핑)
 */
export async function getWordDetails(words: string[]): Promise<DailyWord[]> {
  return await enrichWords(words);
}
