// src/services/learningService.ts
import {
  getUserProfile,
  updateUserProfile,
  addLearningHistory,
  upsertLearnedWord,
  getTodayDate,
  getYesterdayDate,
} from '@infrastructure/db/userDb';
import { useProfileStore } from '@application/store/profileStore';

// ─────────── 단일 책임: 학습 완료 처리 ───────────

/**
 * 특정 날짜의 단어 학습 완료 (여러 단어를 한 번에)
 * - 각 단어를 학습 기록/단어 테이블에 저장
 * - score +0.01 (1회만)
 * - streak 업데이트 (오늘인 경우만)
 * 
 * @param words - 학습한 단어 목록
 * @param studyDate - 학습 날짜 (YYYY-MM-DD), 기본값은 오늘
 */
export async function completeDailyStudy(
  words: string[], 
  studyDate?: string
): Promise<void> {
  if (words.length === 0) return;
  
  const targetDate = studyDate || getTodayDate();
  const isToday = targetDate === getTodayDate();
  
  // 1) 각 단어 기록 저장
  for (const word of words) {
    await recordWordStudy(word, targetDate);
  }
  
  // 2) score 증가 (한 번만) - 오늘인 경우만
  if (isToday) {
    await updateScore(0.05);
  } else {
    await updateScore(0.01);
  }
  
  // 3) Streak 업데이트 - 오늘인 경우만
  if (isToday) {
    await updateStreak(targetDate);
  }
  
  console.log(`✅ [Learning] Daily study completed for ${targetDate}: ${words.length} words${isToday ? ', score +0.5' : ''}`);
}

/**
 * 개별 단어 학습 완료 (단어장 등에서 개별 학습시)
 * - 학습 기록/단어 테이블에 저장
 * - score +0.05 (소량)
 */
export async function completeWordStudy(word: string): Promise<void> {
  const today = getTodayDate();
  
  await recordWordStudy(word, today);
  await updateScore(0.05);
  
  console.log(`✅ [Learning] Word study completed: ${word}, score +0.05`);
}

/**
 * 퀴즈 제출
 * - 정답: 학습 기록 + score +0.1
 * - 오답: 기록만
 */
export async function submitQuiz(word: string, isCorrect: boolean): Promise<void> {
  const today = getTodayDate();
  
  // 1) 퀴즈 기록
  await addLearningHistory(word, 'quiz', isCorrect ? 1 : 0, today);
  
  // 2) 정답시만 처리
  if (isCorrect) {
    await upsertLearnedWord(word, today);
    await updateScore(0.1);
    await updateStreak(today);
    console.log(`✅ [Learning] Quiz correct: ${word}, score +0.1`);
  } else {
    console.log(`❌ [Learning] Quiz incorrect: ${word}, no score change`);
  }
}

/**
 * 일일 출석만 (학습 없이)
 * - score +0.01 (매우 소량)
 */
export async function dailyCheckin(): Promise<void> {
  const today = getTodayDate();
  
  await updateScore(0.01);
  await updateStreak(today);
  
  console.log(`✅ [Learning] Daily check-in, score +0.01`);
}

// ─────────── 단일 책임: 내부 헬퍼 함수들 ───────────

/**
 * 단어 학습 기록 저장
 * - learning_history에 추가
 * - learned_words에 업데이트
 */
async function recordWordStudy(word: string, date: string): Promise<void> {
  await addLearningHistory(word, 'study', null, date);
  await upsertLearnedWord(word, date);
}

/**
 * Score 업데이트
 */
async function updateScore(delta: number): Promise<void> {
  const profile = await getUserProfile();
  if (!profile) return;
  
  const newScore = Math.min(Math.max(0.0, profile.score + delta));
  
  await updateUserProfile({ score: newScore });
  useProfileStore.getState().setProfile({ score: newScore });
  console.log(`📈 [Learning] Score: ${profile.score.toFixed(2)} → ${newScore.toFixed(2)} (${delta > 0 ? '+' : ''}${delta})`);
}

/**
 * Streak 업데이트 (연속 학습 일수)
 */
async function updateStreak(today: string): Promise<void> {
  const profile = await getUserProfile();
  if (!profile) return;
  
  const lastDate = profile.last_study_date;
  let newStreak = profile.streak_days;
  
  if (!lastDate) {
    newStreak = 1;
  } else if (lastDate === today) {
    // 이미 오늘 학습함 (변경 없음)
    return;
  } else {
    const yesterday = getYesterdayDate();
    if (lastDate === yesterday) {
      newStreak += 1;
    } else {
      newStreak = 1; // 연속 끊김
    }
  }
  
  await updateUserProfile({
    streak_days: newStreak,
    last_study_date: today,
  });
  
  console.log(`🔥 [Learning] Streak: ${newStreak} days`);
}
