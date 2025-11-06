// src/services/initService.ts
import { ensureSeedOnce } from '@infrastructure/db/db.bootstrap';
import { ensureUserProfile } from '@infrastructure/db/userDb';
import { getTodayWords } from './Word/dailyRecommendationService';

export async function initializeApp(): Promise<void> {
  // 1) DB 시드 확인
  await ensureSeedOnce();
  
  // 2) 프로필 확인/생성
  await ensureUserProfile();
  
  // 3) 오늘의 단어 미리 준비 (백그라운드)
  getTodayWords().catch(console.error);
}
