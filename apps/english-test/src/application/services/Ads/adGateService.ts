// services/adGateService.ts
import { getDb } from '@infrastructure/db/db.bootstrap';

import { MAX_ADS_PER_DAY } from '@application/config/limits';
import { getKstDateString } from '@shared/utils/date';

export async function getTodayAdRemaining(): Promise<number> {
  const db = getDb();
  const today = getKstDateString();
  const row = await db.getFirstAsync(
    `SELECT count FROM ad_daily_usage WHERE usage_date = ?`,
    [today]
  ) as { count?: number } | undefined;
  console.log(`🔍 [UseGateService] Today's ad usage: ${row?.count} / ${MAX_ADS_PER_DAY} / ${row} / ${today}`);
  const used = row?.count ?? 0;
  return Math.max(0, MAX_ADS_PER_DAY - used);
}

/** 광고 보기 전에 호출: 남은 횟수>0 여부만 반환 */
export async function canWatchAdToday(): Promise<boolean> {
  const remain = await getTodayAdRemaining();
  return remain > 0;
}

/** 광고 시청 성공 직후 호출: 트랜잭션으로 원자적 증가 */
export async function markAdWatched(): Promise<void> {
  const db = getDb();
  const today = getKstDateString();
  const now = Date.now();

  await db.execAsync('BEGIN');
  try {
    // 행 없으면 0으로 생성
    await db.runAsync(
      `INSERT OR IGNORE INTO ad_daily_usage (usage_date, count, updated_at)
       VALUES (?, 0, ?)`,
      [today, now]
    );

    // 상한을 넘지 않게 증가 (경쟁 안전)
    await db.runAsync(
      `UPDATE ad_daily_usage
         SET count = CASE WHEN count < ? THEN count + 1 ELSE count END,
             updated_at = ?
       WHERE usage_date = ?`,
      [MAX_ADS_PER_DAY, now, today]
    );

    await db.execAsync('COMMIT');
  } catch (e) {
    await db.execAsync('ROLLBACK');
    throw e;
  }
}
