// src/components/db/userDb.ts
import { SQLiteBindValue } from 'expo-sqlite';
import { getDb } from '@infrastructure/db/db.bootstrap';
import { getKstDateString } from '@shared/utils/date';

// ─────────── 타입 정의 ───────────
export interface UserProfile {
  id: number;
  user_id: string | null;
  email: string | null;
  name: string | null;
  score: number;
  streak_days: number;
  last_study_date: string | null;
  is_premium: number;
  cloud_synced_at: number | null;
  created_at: number;
  updated_at: number;
}

export interface DailyRecommendation {
  rec_date: string;
  words: string; // JSON string
  target_zipf: number;
  created_at: number;
}

export interface LearningHistory {
  id: number;
  word: string;
  activity_type: 'study' | 'quiz';
  is_correct: number | null;
  study_date: string;
  created_at: number;
}

export interface LearnedWord {
  word: string;
  first_learned_at: string;
  last_reviewed_at: string;
}

// ─────────── 유저 프로필 ───────────
export async function getUserProfile(): Promise<UserProfile | null> {
  const db = getDb();
  const profile = await db.getFirstAsync(
    'SELECT * FROM user_profile WHERE id = 1'
  ) as UserProfile | null;
  return profile ?? null;
}

export async function ensureUserProfile(): Promise<UserProfile> {
  let profile = await getUserProfile();
  if (!profile) {
    const db = getDb();
    const now = Date.now();
    await db.runAsync(
      `INSERT INTO user_profile (id, score, created_at, updated_at)
       VALUES (1, 0, ?, ?)`,  // ✅ 초기값 0 (완전 초보)
      [now, now]
    );
    profile = await getUserProfile();
    console.log('✅ [UserDB] Created initial profile with score=0 (beginner)');
  }
  return profile!;
}

export async function updateUserProfile(updates: Partial<UserProfile>): Promise<void> {
  const db = getDb();
  const fields = Object.keys(updates).filter(k => k !== 'id');
  const setClause = fields.map(f => `${f} = ?`).join(', ');
  const values = fields.map(f => (updates as any)[f]);
  
  await db.runAsync(
    `UPDATE user_profile SET ${setClause}, updated_at = ? WHERE id = 1`,
    [...values, Date.now()] as SQLiteBindValue[]
  );
}

// ─────────── 데일리 추천 ───────────
export async function getDailyRecommendation(date: string): Promise<DailyRecommendation | null> {
  const db = getDb();
  const rec = await db.getFirstAsync(
    'SELECT * FROM daily_recommendations WHERE rec_date = ?',
    [date]
  ) as DailyRecommendation | null;
  return rec ?? null;
}

export async function saveDailyRecommendation(
  date: string,
  words: string[],
  targetZipf: number
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT OR REPLACE INTO daily_recommendations (rec_date, words, target_zipf, created_at)
     VALUES (?, ?, ?, ?)`,
    [date, JSON.stringify(words), targetZipf, Date.now()]
  );
}

// ─────────── 학습 기록 ───────────
export async function addLearningHistory(
  word: string,
  activityType: 'study' | 'quiz',
  isCorrect: number | null,
  studyDate: string
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO learning_history (word, activity_type, is_correct, study_date, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [word, activityType, isCorrect, studyDate, Date.now()]
  );
}

/**
 * 특정 날짜에 학습을 완료했는지 확인합니다
 * 
 * @param studyDate - 확인할 날짜 (YYYY-MM-DD)
 * @returns Promise<boolean> - 완료 여부
 */
export async function isDateCompleted(studyDate: string): Promise<boolean> {
  const db = getDb();
  const result = await db.getFirstAsync(
    `SELECT COUNT(*) as count FROM learning_history 
     WHERE study_date = ? AND activity_type = 'study'`,
    [studyDate]
  ) as { count: number } | null;
  
  return (result?.count ?? 0) > 0;
}

/**
 * 최근 N일 동안 학습을 완료한 날짜 목록을 반환합니다.
 *
 * @param days - 조회할 기간(일수)
 */
export async function getCompletedDatesSince(days: number): Promise<string[]> {
  const db = getDb();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  const cutoff = formatDate(cutoffDate);

  const rows = await db.getAllAsync(
    `SELECT DISTINCT study_date FROM learning_history
     WHERE activity_type = 'study' AND study_date >= ?
     ORDER BY study_date DESC`,
    [cutoff]
  ) as Array<{ study_date: string }>;

  return rows.map(row => row.study_date);
}

export async function getRecentLearnedWords(days: number): Promise<string[]> {
  const db = getDb();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  const cutoff = formatDate(cutoffDate);
  
  const rows = await db.getAllAsync(
    `SELECT DISTINCT word FROM learned_words 
     WHERE last_reviewed_at >= ?`,
    [cutoff]
  ) as Array<{ word: string }>;
  return rows.map(r => r.word);
}

export async function getEarliestStudyDate(): Promise<string | null> {
  const db = getDb();
  const row = await db.getFirstAsync(
    `SELECT MIN(study_date) AS firstDate
     FROM learning_history
     WHERE activity_type = 'study'`
  ) as { firstDate: string | null } | null;

  return row?.firstDate ?? null;
}

export interface WordStudyStat {
  word: string;
  lastStudiedAt: string | null;
  studyCount: number;
}

export interface RecommendationStats {
  totalWords: number;
  uniqueWords: number;
  daysWithRecommendations: number;
}

export async function getWordStudyStatsBetween(
  startDate: string,
  endDate: string
): Promise<WordStudyStat[]> {
  const db = getDb();
  const rows = await db.getAllAsync(
    `SELECT word,
            MAX(study_date) AS lastStudiedAt,
            COUNT(*) AS studyCount
     FROM learning_history
     WHERE activity_type = 'study'
       AND study_date BETWEEN ? AND ?
     GROUP BY word`,
    [startDate, endDate]
  ) as Array<{ word: string; lastStudiedAt: string | null; studyCount: number }>;

  return rows.map(row => ({
    word: row.word,
    lastStudiedAt: row.lastStudiedAt,
    studyCount: row.studyCount,
  }));
}

export async function getCompletedDatesBetween(
  startDate: string,
  endDate: string
): Promise<string[]> {
  const db = getDb();
  const rows = await db.getAllAsync(
    `SELECT DISTINCT study_date FROM learning_history
     WHERE activity_type = 'study'
       AND study_date BETWEEN ? AND ?
     ORDER BY study_date`,
    [startDate, endDate]
  ) as Array<{ study_date: string }>;

  return rows.map(row => row.study_date);
}

export async function getRecommendationStatsBetween(
  startDate: string,
  endDate: string
): Promise<RecommendationStats> {
  const db = getDb();
  const rows = await db.getAllAsync(
    `SELECT rec_date, words FROM daily_recommendations
     WHERE rec_date BETWEEN ? AND ?
     ORDER BY rec_date`,
    [startDate, endDate]
  ) as Array<{ rec_date: string; words: string }>;

  const unique = new Set<string>();
  let total = 0;
  let days = 0;

  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.words) as string[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        days += 1;
        total += parsed.length;
        parsed.forEach(word => unique.add(word));
      }
    } catch (error) {
      console.warn('⚠️ [UserDB] Failed to parse recommendation payload:', error);
    }
  }

  return {
    totalWords: total,
    uniqueWords: unique.size,
    daysWithRecommendations: days,
  };
}

export async function getTotalLearnedWordCount(): Promise<number> {
  const db = getDb();
  const row = await db.getFirstAsync(
    'SELECT COUNT(*) AS count FROM learned_words'
  ) as { count: number } | null;
  return row?.count ?? 0;
}

export async function getRecommendationStatsBetween2(
  startDate: string,
  endDate: string
): Promise<RecommendationStats> {
  const db = getDb();
  const rows = await db.getAllAsync(
    `SELECT rec_date, words FROM daily_recommendations
     WHERE rec_date BETWEEN ? AND ?
     ORDER BY rec_date`,
    [startDate, endDate]
  ) as Array<{ rec_date: string; words: string }>;

  const unique = new Set<string>();
  let total = 0;
  let days = 0;

  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.words) as string[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        days += 1;
        total += parsed.length;
        parsed.forEach(word => unique.add(word));
      }
    } catch (error) {
      console.warn('⚠️ [UserDB] Failed to parse recommendation payload:', error);
    }
  }

  return {
    totalWords: total,
    uniqueWords: unique.size,
    daysWithRecommendations: days,
  };
}

export async function upsertLearnedWord(
  word: string,
  studyDate: string
): Promise<void> {
  const db = getDb();
  await db.runAsync(
    `INSERT INTO learned_words (word, first_learned_at, last_reviewed_at)
     VALUES (?, ?, ?)
     ON CONFLICT(word) DO UPDATE SET last_reviewed_at=excluded.last_reviewed_at`,
    [word, studyDate, studyDate]
  );
}

export async function getRWithOutKoreanMeaningsWords(days: number): Promise<string[]> {
  const db = getDb();
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);
  const cutoff = formatDate(cutoffDate);
  
  const rows = await db.getAllAsync(
    `SELECT DISTINCT word FROM words.words_master 
     WHERE word not IN (
       SELECT word FROM words.dict_ko WHERE gloss IS NOT NULL
     )`,
  ) as Array<{ word: string }>;
  return rows.map(r => r.word);
}

// ─────────── 유틸 ───────────
function formatDate(d: Date): string {
  console.log('[formatDate]', d, d.toISOString());
  return d.toISOString().split('T')[0]; // YYYY-MM-DD
}

export function getTodayDate(): string {
  // return formatDate(new Date());
  return getKstDateString();
}

export function getYesterdayDate(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return formatDate(d);
}
