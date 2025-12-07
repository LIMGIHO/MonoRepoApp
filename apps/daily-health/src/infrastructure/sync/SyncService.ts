import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase/supabase';
import { AppStorage } from '../storage/appStorage';

const LAST_SYNC_KEY_PREFIX = 'last_sync_time_';

type TableName = 'programs' | 'profile' | 'workout_logs';

const PREMIUM_CACHE_KEY = 'premium_status_cache';
const CACHE_DURATION = 1000 * 60 * 60; // 1시간

export const SyncService = {
    // 메모리 캐시
    _isPremium: null as boolean | null,
    _lastCheck: 0,

    /**
     * 프리미엄 유저인지 확인합니다. (캐싱 적용)
     */
    async checkPremiumStatus(userId: string): Promise<boolean> {
        const now = Date.now();

        // 1. 메모리 캐시 확인 (유효기간 내)
        if (this._isPremium !== null && (now - this._lastCheck < CACHE_DURATION)) {
            return this._isPremium;
        }

        // 2. AsyncStorage 캐시 확인 (앱 재실행 시)
        try {
            const cached = await AsyncStorage.getItem(PREMIUM_CACHE_KEY);
            if (cached) {
                const { isPremium, timestamp } = JSON.parse(cached);
                if (now - timestamp < CACHE_DURATION) {
                    this._isPremium = isPremium;
                    this._lastCheck = timestamp;
                    return isPremium;
                }
            }
        } catch (e) {
            // ignore cache error
        }

        // 3. 서버 확인
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('is_premium, premium_until')
                .eq('id', userId)
                .single();

            if (error || !data) {
                console.warn('[Sync] Failed to check premium status:', error);
                return false;
            }

            const profile = data as any;
            const isLifetimePremium = profile.is_premium === true;
            const hasValidSubscription = profile.premium_until
                ? new Date(profile.premium_until) > new Date()
                : false;

            const isPremium = isLifetimePremium || hasValidSubscription;


            // 캐시 업데이트
            this._isPremium = isPremium;
            this._lastCheck = now;
            await AsyncStorage.setItem(PREMIUM_CACHE_KEY, JSON.stringify({ isPremium, timestamp: now }));

            return isPremium;
        } catch (e) {
            console.error('[Sync] Error checking premium status:', e);
            return false;
        }
    },

    /**
     * 모든 데이터를 동기화합니다. (앱 실행 시, 또는 수동 동기화 시 호출)
     */
    async syncAll(): Promise<void> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            console.log('[Sync] Skipped: No active session');
            return;
        }

        const userId = session.user.id;

        // 프리미엄 체크
        const isPremium = await this.checkPremiumStatus(userId);
        if (!isPremium) {
            console.log('[Sync] Skipped: User is not premium');
            return;
        }

        console.log('[Sync] Starting sync for user:', userId);

        try {
            await Promise.all([
                this.syncTable('programs', userId),
                this.syncTable('profile', userId),
                this.syncTable('workout_logs', userId),
            ]);
            console.log('[Sync] Completed successfully');
        } catch (error) {
            console.error('[Sync] Failed:', error);
        }
    },

    /**
     * 특정 테이블을 양방향 동기화합니다.
     */
    async syncTable(table: TableName, userId: string): Promise<void> {
        // 1. Push: 로컬 변경사항을 서버로 업로드
        await this.pushLocalChanges(table, userId);

        // 2. Pull: 서버 변경사항을 로컬로 다운로드
        await this.pullRemoteChanges(table, userId);
    },

    async pushLocalChanges(table: TableName, userId: string): Promise<void> {
        const unsyncedData = await AppStorage.getUnsyncedData(table);
        if (unsyncedData.length === 0) return;

        console.log(`[Sync] Pushing ${unsyncedData.length} changes for ${table}`);

        // Supabase 테이블 이름 매핑
        const remoteTableName = table === 'profile' ? 'profiles' : table;

        for (const row of unsyncedData) {
            try {
                // 데이터 변환: 로컬 DB 컬럼 -> Supabase 컬럼
                const payload: any = {
                    user_id: userId,
                    data: JSON.parse(row.data), // JSON 문자열을 객체로 변환하여 JSONB 컬럼에 저장
                    updated_at: row.updatedAt,
                    deleted_at: row.deletedAt,
                    synced_at: new Date().toISOString(),
                };

                // 테이블별 고유 컬럼 추가
                if (table === 'programs') {
                    payload.id = row.id;
                } else if (table === 'workout_logs') {
                    payload.id = row.id;
                    payload.program_id = row.programId;
                    payload.day_id = row.dayId;
                    payload.log_date = row.logDate;
                    payload.status = row.status;
                } else if (table === 'profile') {
                    // Profile은 PK가 user_id임
                    payload.user_id = userId;
                }

                // Upsert 실행
                const { error } = await supabase
                    .from(remoteTableName)
                    .upsert(payload);

                if (error) throw error;

                // 성공 시 로컬에 동기화 완료 표시
                await AppStorage.markAsSynced(table, [row.id]);
            } catch (e) {
                console.error(`[Sync] Failed to push ${table} row ${row.id}:`, e);
            }
        }
    },

    async pullRemoteChanges(table: TableName, userId: string): Promise<void> {
        const lastSyncKey = `${LAST_SYNC_KEY_PREFIX}${table}`;
        const lastSyncTimeStr = await AsyncStorage.getItem(lastSyncKey);
        const lastSyncTime = lastSyncTimeStr ? parseInt(lastSyncTimeStr, 10) : 0;

        // Supabase 테이블 이름 매핑
        const remoteTableName = table === 'profile' ? 'profiles' : table;

        // 마지막 동기화 이후 변경된 데이터 조회
        const { data, error } = await supabase
            .from(remoteTableName)
            .select('*')
            .gt('updated_at', lastSyncTime); // updated_at은 bigint(milliseconds) 가정

        if (error) {
            console.error(`[Sync] Failed to pull ${table}:`, error);
            return;
        }

        if (!data || data.length === 0) return;

        console.log(`[Sync] Pulled ${data.length} changes for ${table}`);

        // 데이터 변환: Supabase 컬럼 -> 로컬 DB 컬럼
        const rowsToUpsert = data.map((row: any) => {
            const localRow: any = {
                data: row.data, // Supabase JSONB는 이미 객체임
                updatedAt: row.updated_at,
                deletedAt: row.deleted_at,
            };

            if (table === 'programs') {
                localRow.id = row.id;
            } else if (table === 'workout_logs') {
                localRow.id = row.id;
                localRow.programId = row.program_id;
                localRow.dayId = row.day_id;
                localRow.logDate = row.log_date;
                localRow.status = row.status;
            } else if (table === 'profile') {
                localRow.id = 'profile'; // 로컬에서는 고정 ID 사용
            }

            return localRow;
        });

        // 로컬 DB 업데이트
        await AppStorage.upsertFromSync(table, rowsToUpsert);

        // 마지막 동기화 시간 업데이트 (가장 최신 updatedAt 사용)
        const maxUpdatedAt = Math.max(...data.map((d: any) => d.updated_at));
        await AsyncStorage.setItem(lastSyncKey, maxUpdatedAt.toString());
    }
};
