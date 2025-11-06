// src/services/rewardService.ts
/**
 * 보상 서비스
 * 단일 책임: 보상 지급 및 과거 날짜 잠금 해제 로직
 */

import { generateWordsForDate } from './Word/dailyRecommendationService';
import {
  ensureUserProfile,
  saveDailyRecommendation,
} from '@infrastructure/db/userDb';
import { showRewardedAd, isAdAvailable } from './Ads/adService';
import { canWatchAdToday, markAdWatched } from '@application/services/Ads/adGateService';

/**
 * 광고 시청 후 과거 날짜의 단어를 잠금 해제합니다
 * 
 * 책임:
 * 1. 광고 표시 (adService 위임)
 * 2. 보상 검증
 * 3. 해당 날짜의 단어 생성 (dailyRecommendationService 위임)
 * 4. DB에 저장
 * 
 * @param dateStr - 잠금 해제할 날짜 (YYYY-MM-DD)
 * @returns Promise<boolean> - 성공 여부
 */
export async function unlockPastDateWithAd(dateStr: string): Promise<boolean> {
  console.log(`🔓 [RewardService] Unlocking date: ${dateStr}`);
  
  try {

    // 일일 한도 확인
    const ok = await canWatchAdToday();
    if (!ok) {
      throw new Error('오늘 광고 시청 한도를 모두 사용했습니다.');
    }

    // 1. 광고가 사용 가능한지 확인
    const adReady = await isAdAvailable();
    if (!adReady) {
      throw new Error('광고를 불러올 수 없습니다. 잠시 후 다시 시도해주세요.');
    }
    
    // 2. 광고 표시 및 완료 대기
    const reward = await showRewardedAd();
    console.log('✅ [RewardService] Ad reward received:', reward);
    
    // 3. 보상 타입 검증
    if (reward.type !== 'unlock_date') {
      throw new Error('잘못된 보상 타입입니다.');
    }
    
    // 4. 해당 날짜의 단어 생성
    const profile = await ensureUserProfile();
    const words = await generateWordsForDate(dateStr, profile.score);
    
    if (words.length === 0) {
      throw new Error('단어를 생성할 수 없습니다.');
    }
    
    // 5. 생성된 단어를 DB에 저장
    await saveDailyRecommendation(
      dateStr, 
      words.map(w => w.word), 
      profile.score
    );
    
    console.log(`✅ [RewardService] Unlocked ${words.length} words for ${dateStr}`);
    
    // 6. 광고 시청 기록 저장 (선택)
    await recordAdWatch(dateStr);

    // 7. 리워드 횟수 저장
    await markAdWatched();
    
    return true;
  } catch (error: any) {
    console.error('❌ [RewardService] Unlock failed:', error);
    throw error;
  }
}

/**
 * 광고 시청 기록을 저장합니다
 * 
 * @param dateStr - 잠금 해제한 날짜
 */
async function recordAdWatch(dateStr: string): Promise<void> {
  // TODO: ad_watch_log 테이블에 기록
  // - watched_at: 시청 시간
  // - unlocked_date: 잠금 해제한 날짜
  // - reward_type: 'unlock_date'
  console.log(`📝 [RewardService] Recorded ad watch for ${dateStr}`);
}

/**
 * 사용자가 오늘 시청한 광고 횟수를 반환합니다
 * 
 * @returns Promise<number>
 */
export async function getTodayAdWatchCount(): Promise<number> {
  // TODO: DB에서 오늘 날짜의 광고 시청 횟수 조회
  return 0;
}
