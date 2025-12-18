import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../supabase/supabase';
import { AppStorage } from '../storage/appStorage';
import type { WorkoutProgram } from '../../domain/entities/program';

const LAST_SYNC_KEY_PREFIX = 'last_sync_time_';

type TableName = 'programs' | 'profile' | 'workout_logs';

const PREMIUM_CACHE_KEY = 'premium_status_cache';
const CACHE_DURATION = 1000 * 60 * 60; // 1시간
const SYNC_WINDOW_DAYS = 30;
const SYNC_WINDOW_MS = SYNC_WINDOW_DAYS * 24 * 60 * 60 * 1000;
const MANUAL_SYNC_KEY = 'manual_sync_last_time';
const MANUAL_SYNC_COOLDOWN_MS = 1000 * 60 * 60 * 24; // 하루 1회
const MONTH_SYNC_LIMIT_PER_DAY = 1;
const MONTH_SYNC_COUNT_PREFIX = 'month_sync_count_'; // + YYYY-MM-DD

const DEFAULT_PROGRAM_NAMES = ['StrongLifts 5x5', '5x5 베이식 프로그램'];

const getTodayKey = (): string => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

const FULL_DOWNLOAD_USAGE_KEY = 'full_workout_download';
const FULL_DOWNLOAD_LIMIT_PER_DAY = 1;

type FullDownloadUsage = { date: string; count: number };

const parseFullDownloadUsage = (value: unknown): FullDownloadUsage | null => {
    if (!value || typeof value !== 'object') return null;
    const v = value as any;
    if (typeof v.date !== 'string') return null;
    if (!Number.isFinite(v.count)) return null;
    return { date: v.date.slice(0, 10), count: Math.max(0, Math.floor(v.count)) };
};

const getProfileDataObject = (row: any): Record<string, unknown> => {
    if (row && typeof row === 'object' && row.data && typeof row.data === 'object') {
        return row.data as Record<string, unknown>;
    }
    return {};
};

const parsePremiumUntilValue = (value: unknown): Date | null => {
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
        const parsed = new Date(value);
        return Number.isFinite(parsed.getTime()) ? parsed : null;
    }
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (/^\d+$/.test(trimmed)) {
        const asNumber = Number(trimmed);
        if (Number.isFinite(asNumber) && asNumber > 0) {
            const parsed = new Date(asNumber);
            return Number.isFinite(parsed.getTime()) ? parsed : null;
        }
    }
    const parsed = new Date(trimmed);
    return Number.isFinite(parsed.getTime()) ? parsed : null;
};

type PremiumCachePayload = { isPremium: boolean; timestamp: number; premiumUntilMs?: number | null };

const parsePremiumCachePayload = (raw: string, now: number): PremiumCachePayload | null => {
    try {
        const parsed = JSON.parse(raw) as any;
        if (!parsed || typeof parsed !== 'object') return null;
        if (!Number.isFinite(parsed.timestamp)) return null;
        if (now - parsed.timestamp >= CACHE_DURATION) return null;
        const isPremium = Boolean(parsed.isPremium);
        const premiumUntilMs =
            Number.isFinite(parsed.premiumUntilMs) ? (parsed.premiumUntilMs as number) : null;
        // If cached premium is true but expiry has passed, invalidate it.
        if (isPremium && premiumUntilMs && premiumUntilMs <= now) {
            return null;
        }
        return { isPremium, timestamp: parsed.timestamp, premiumUntilMs };
    } catch {
        return null;
    }
};

const isDefaultProgram = (program: Partial<WorkoutProgram> | null | undefined): boolean => {
    if (!program) return false;
    if ((program as any).isDefault === true) return true;
    const name = (program as any).name;
    return typeof name === 'string' && DEFAULT_PROGRAM_NAMES.includes(name);
};

const safeParseProgram = (raw: unknown): WorkoutProgram | null => {
    if (raw && typeof raw === 'object') {
        return raw as WorkoutProgram;
    }
    if (typeof raw !== 'string') {
        return null;
    }
    try {
        return JSON.parse(raw) as WorkoutProgram;
    } catch {
        return null;
    }
};

const formatMaybeNumber = (value: unknown): string => {
    if (Number.isFinite(value as number)) {
        const numeric = value as number;
        return Number.isInteger(numeric) ? `${numeric}` : `${Math.round(numeric * 10) / 10}`;
    }
    return '-';
};

const summarizeExerciseDiff = (localExercise: any, remoteExercise: any): string[] => {
    const diffs: string[] = [];

    if ((localExercise?.metricType ?? 'weight') !== (remoteExercise?.metricType ?? 'weight')) {
        diffs.push(`기록 ${localExercise?.metricType ?? 'weight'}→${remoteExercise?.metricType ?? 'weight'}`);
    }
    if ((localExercise?.sets ?? 0) !== (remoteExercise?.sets ?? 0)) {
        diffs.push(`세트 ${formatMaybeNumber(localExercise?.sets)}→${formatMaybeNumber(remoteExercise?.sets)}`);
    }
    if ((localExercise?.reps ?? 0) !== (remoteExercise?.reps ?? 0)) {
        diffs.push(`기본횟수 ${formatMaybeNumber(localExercise?.reps)}→${formatMaybeNumber(remoteExercise?.reps)}`);
    }
    if ((localExercise?.restSeconds ?? 0) !== (remoteExercise?.restSeconds ?? 0)) {
        diffs.push(`휴식 ${formatMaybeNumber(localExercise?.restSeconds)}→${formatMaybeNumber(remoteExercise?.restSeconds)}`);
    }
    if ((localExercise?.weightKg ?? 0) !== (remoteExercise?.weightKg ?? 0)) {
        diffs.push(`중량 ${formatMaybeNumber(localExercise?.weightKg)}→${formatMaybeNumber(remoteExercise?.weightKg)}`);
    }
    if ((localExercise?.autoIncrementKg ?? 0) !== (remoteExercise?.autoIncrementKg ?? 0)) {
        diffs.push(`증량 ${formatMaybeNumber(localExercise?.autoIncrementKg)}→${formatMaybeNumber(remoteExercise?.autoIncrementKg)}`);
    }
    if ((localExercise?.autoIncrementSeconds ?? 0) !== (remoteExercise?.autoIncrementSeconds ?? 0)) {
        diffs.push(
            `증가(초) ${formatMaybeNumber(localExercise?.autoIncrementSeconds)}→${formatMaybeNumber(remoteExercise?.autoIncrementSeconds)}`
        );
    }
    if (JSON.stringify(localExercise?.setTargets ?? null) !== JSON.stringify(remoteExercise?.setTargets ?? null)) {
        diffs.push('세트별 목표 변경');
    }
    if (JSON.stringify(localExercise?.setWeights ?? null) !== JSON.stringify(remoteExercise?.setWeights ?? null)) {
        diffs.push('세트별 중량 변경');
    }

    return diffs;
};

const summarizeProgramDiff = (
    localProgram: WorkoutProgram,
    remoteProgram: WorkoutProgram
): { summary: string; details: string[] } => {
    const details: string[] = [];

    if ((localProgram.name ?? '') !== (remoteProgram.name ?? '')) {
        details.push(`이름 "${localProgram.name}"→"${remoteProgram.name}"`);
    }
    if ((localProgram.splitCount ?? 0) !== (remoteProgram.splitCount ?? 0)) {
        details.push(`분할 ${formatMaybeNumber(localProgram.splitCount)}→${formatMaybeNumber(remoteProgram.splitCount)}`);
    }

    const localDays = Array.isArray(localProgram.days) ? localProgram.days : [];
    const remoteDays = Array.isArray(remoteProgram.days) ? remoteProgram.days : [];
    const maxDays = Math.max(localDays.length, remoteDays.length);
    let changedExerciseDays = 0;
    const changedExerciseLabels: string[] = [];

    for (let idx = 0; idx < maxDays; idx += 1) {
        const localDay = localDays[idx];
        const remoteDay = remoteDays[idx];
        const dayLabel = `Day ${idx + 1}`;

        if (!localDay && remoteDay) {
            details.push(`${dayLabel} 추가`);
            continue;
        }
        if (localDay && !remoteDay) {
            details.push(`${dayLabel} 삭제`);
            continue;
        }
        if (!localDay || !remoteDay) {
            continue;
        }

        const localTitle = (localDay.title ?? '').trim();
        const remoteTitle = (remoteDay.title ?? '').trim();
        if (localTitle !== remoteTitle) {
            details.push(`${dayLabel} 제목 "${localTitle || dayLabel}"→"${remoteTitle || dayLabel}"`);
        }

        const localExercises = Array.isArray((localDay as any).exercises) ? (localDay as any).exercises : [];
        const remoteExercises = Array.isArray((remoteDay as any).exercises) ? (remoteDay as any).exercises : [];
        const localMap = new Map<string, any>();
        localExercises.forEach((exercise: any) => localMap.set(exercise.id, exercise));
        const remoteMap = new Map<string, any>();
        remoteExercises.forEach((exercise: any) => remoteMap.set(exercise.id, exercise));

        const added = remoteExercises.filter((exercise: any) => !localMap.has(exercise.id));
        const removed = localExercises.filter((exercise: any) => !remoteMap.has(exercise.id));

        let changedExercises = 0;
        remoteExercises.forEach((exercise: any) => {
            const localExercise = localMap.get(exercise.id);
            if (!localExercise) return;
            const diffs = summarizeExerciseDiff(localExercise, exercise);
            if (diffs.length === 0) return;
            changedExercises += 1;
            if (changedExerciseLabels.length < 3) {
                changedExerciseLabels.push(`${dayLabel} ${exercise.name ?? '운동'}(${diffs.slice(0, 2).join(', ')})`);
            }
        });

        if (added.length > 0 || removed.length > 0 || changedExercises > 0) {
            changedExerciseDays += 1;
            const title = remoteTitle || localTitle || dayLabel;
            const counts: string[] = [];
            if (added.length > 0) counts.push(`추가 ${added.length}`);
            if (removed.length > 0) counts.push(`삭제 ${removed.length}`);
            if (changedExercises > 0) counts.push(`변경 ${changedExercises}`);
            details.push(`${dayLabel}(${title}) 운동 ${counts.join(', ')}`);
        }
    }

    if (JSON.stringify(localProgram.settings ?? null) !== JSON.stringify(remoteProgram.settings ?? null)) {
        details.push('설정 변경');
    }

    if (details.length === 0) {
        const localUpdated = localProgram.updatedAt ?? 0;
        const remoteUpdated = remoteProgram.updatedAt ?? 0;
        if (localUpdated !== remoteUpdated) {
            details.push('수정 시간만 다름');
        }
    }

    const summaryParts: string[] = [];
    const splitDiff = details.find((item) => item.startsWith('분할 '));
    if (splitDiff) summaryParts.push(splitDiff);
    if (changedExerciseDays > 0) summaryParts.push(`운동 변경 Day ${changedExerciseDays}개`);
    if (changedExerciseLabels.length > 0) summaryParts.push(changedExerciseLabels.join(' / '));
    if (details.includes('설정 변경')) summaryParts.push('설정 변경');
    if (summaryParts.length === 0) summaryParts.push(details[0] ?? '내용 변경');

    return { summary: summaryParts.join(', '), details };
};

const formatExerciseNameList = (items: any[], limit = 4): string => {
    const names = items
        .map((item) => (item?.name ?? '').toString().trim())
        .filter((name) => name.length > 0);
    if (names.length === 0) return '-';
    if (names.length <= limit) return names.join(', ');
    return `${names.slice(0, limit).join(', ')} 외 ${names.length - limit}개`;
};

const formatProgramDiffForPopup = (localProgram: WorkoutProgram, remoteProgram: WorkoutProgram): string[] => {
    const lines: string[] = [];

    if ((localProgram.splitCount ?? 0) !== (remoteProgram.splitCount ?? 0)) {
        lines.push(`- 분할: ${formatMaybeNumber(localProgram.splitCount)} → ${formatMaybeNumber(remoteProgram.splitCount)}`);
    }

    const localDays = Array.isArray(localProgram.days) ? localProgram.days : [];
    const remoteDays = Array.isArray(remoteProgram.days) ? remoteProgram.days : [];
    const maxDays = Math.max(localDays.length, remoteDays.length);

    for (let idx = 0; idx < maxDays; idx += 1) {
        const localDay = localDays[idx];
        const remoteDay = remoteDays[idx];
        const dayIndex = idx + 1;
        const dayLabel = `Day ${dayIndex}`;

        if (!localDay && remoteDay) {
            lines.push(`- ${dayLabel}: 추가됨`);
            continue;
        }
        if (localDay && !remoteDay) {
            lines.push(`- ${dayLabel}: 삭제됨`);
            continue;
        }
        if (!localDay || !remoteDay) continue;

        const localTitle = (localDay.title ?? '').trim();
        const remoteTitle = (remoteDay.title ?? '').trim();
        const title = remoteTitle || localTitle || dayLabel;

        const localExercises = Array.isArray((localDay as any).exercises) ? (localDay as any).exercises : [];
        const remoteExercises = Array.isArray((remoteDay as any).exercises) ? (remoteDay as any).exercises : [];
        const localMap = new Map<string, any>();
        localExercises.forEach((exercise: any) => localMap.set(exercise.id, exercise));
        const remoteMap = new Map<string, any>();
        remoteExercises.forEach((exercise: any) => remoteMap.set(exercise.id, exercise));

        const added = remoteExercises.filter((exercise: any) => !localMap.has(exercise.id));
        const removed = localExercises.filter((exercise: any) => !remoteMap.has(exercise.id));
        const changed: Array<{ name: string; diffs: string[] }> = [];

        remoteExercises.forEach((exercise: any) => {
            const localExercise = localMap.get(exercise.id);
            if (!localExercise) return;
            const diffs = summarizeExerciseDiff(localExercise, exercise);
            if (diffs.length === 0) return;
            changed.push({
                name: (exercise.name ?? '운동').toString(),
                diffs,
            });
        });

        const titleChanged = localTitle !== remoteTitle;
        const hasExerciseChange = added.length > 0 || removed.length > 0 || changed.length > 0;
        if (!titleChanged && !hasExerciseChange) {
            continue;
        }

        const parts: string[] = [];
        if (added.length > 0) parts.push(`추가: ${formatExerciseNameList(added)}`);
        if (removed.length > 0) parts.push(`삭제: ${formatExerciseNameList(removed)}`);
        if (changed.length > 0) {
            const changedLabels = changed.slice(0, 3).map((item) => `${item.name}(${item.diffs.slice(0, 2).join(', ')})`);
            parts.push(`변경: ${changedLabels.join(', ')}${changed.length > 3 ? ` 외 ${changed.length - 3}개` : ''}`);
        }

        if (titleChanged) {
            lines.push(`- ${dayLabel}(${localTitle || dayLabel} → ${remoteTitle || dayLabel}): ${parts.join(' / ') || '변경됨'}`);
        } else {
            lines.push(`- ${dayLabel}(${title}): ${parts.join(' / ') || '변경됨'}`);
        }
    }

    if (JSON.stringify(localProgram.settings ?? null) !== JSON.stringify(remoteProgram.settings ?? null)) {
        lines.push('- 설정: 변경됨');
    }

    return lines.length > 0 ? lines : ['- 변경된 항목을 요약할 수 없어요.'];
};

const isWithinSyncWindow = (logDate?: string | null): boolean => {
    if (!logDate) return false;
    const cutoff = new Date(Date.now() - SYNC_WINDOW_MS);
    const parsed = new Date(logDate);
    return parsed >= cutoff;
};

const getSyncCutoffDateString = (): string => {
    const cutoff = new Date(Date.now() - SYNC_WINDOW_MS);
    return cutoff.toISOString().slice(0, 10); // YYYY-MM-DD
};

const getManualSyncStatus = async (): Promise<{ allowed: boolean; remainingMs: number; lastSyncAt: number | null }> => {
    const raw = await AsyncStorage.getItem(MANUAL_SYNC_KEY);
    const lastSyncAt = raw ? parseInt(raw, 10) : null;
    const now = Date.now();
    if (!lastSyncAt) {
        return { allowed: true, remainingMs: 0, lastSyncAt: null };
    }
    const elapsed = now - lastSyncAt;
    const remainingMs = Math.max(0, MANUAL_SYNC_COOLDOWN_MS - elapsed);
    return { allowed: remainingMs <= 0, remainingMs, lastSyncAt };
};

const markManualSyncedNow = async (): Promise<void> => {
    await AsyncStorage.setItem(MANUAL_SYNC_KEY, Date.now().toString());
};

const getMonthBounds = (date: Date): { start: string; end: string } => {
    const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1));
    const end = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
    return {
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
    };
};

const canSyncMonthToday = async (): Promise<{ allowed: boolean; remaining: number }> => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const raw = await AsyncStorage.getItem(`${MONTH_SYNC_COUNT_PREFIX}${todayKey}`);
    const count = raw ? Number.parseInt(raw, 10) : 0;
    return { allowed: count < MONTH_SYNC_LIMIT_PER_DAY, remaining: Math.max(0, MONTH_SYNC_LIMIT_PER_DAY - count) };
};

const incrementMonthSyncCount = async (): Promise<void> => {
    const todayKey = new Date().toISOString().slice(0, 10);
    const raw = await AsyncStorage.getItem(`${MONTH_SYNC_COUNT_PREFIX}${todayKey}`);
    const count = raw ? Number.parseInt(raw, 10) : 0;
    await AsyncStorage.setItem(`${MONTH_SYNC_COUNT_PREFIX}${todayKey}`, String(count + 1));
};

export const SyncService = {
    // 메모리 캐시
    _isPremium: null as boolean | null,
    _lastCheck: 0,
    // 외부에서 등록하는 프로그램 동기화 완료 콜백
    onProgramsSynced: null as (() => void) | null,

    /**
     * 수동 동기화 가능 여부와 남은 쿨다운을 반환합니다.
     */
    async getManualSyncStatus() {
        return getManualSyncStatus();
    },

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
                const payload = parsePremiumCachePayload(cached, now);
                if (payload) {
                    this._isPremium = payload.isPremium;
                    this._lastCheck = payload.timestamp;
                    return payload.isPremium;
                }
            }
        } catch (e) {
            // ignore cache error
        }

        // 3. 서버 확인
        try {
            const { data, error } = await supabase
                .from('profiles')
                .select('user_id, is_premium, premium_until')
                .eq('user_id', userId)
                .single();

            if (error || !data) {
                console.warn('[Sync] Failed to check premium status:', error);
                return false;
            }

            const profile = data as any;
            const premiumUntil = parsePremiumUntilValue(profile.premium_until);
            // Premium is active only when the flag is true, and the time window (if any) is valid.
            const isPremium = profile.is_premium === true && (!premiumUntil || premiumUntil.getTime() > now);


            // 캐시 업데이트
            this._isPremium = isPremium;
            this._lastCheck = now;
            await AsyncStorage.setItem(
                PREMIUM_CACHE_KEY,
                JSON.stringify({ isPremium, timestamp: now, premiumUntilMs: premiumUntil ? premiumUntil.getTime() : null })
            );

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

    async syncProgramsIfPremium(programIds?: string[]): Promise<{ ok: boolean; reason?: string }> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            return { ok: false, reason: 'no-session' };
        }
        const isPremium = await this.checkPremiumStatus(session.user.id);
        if (!isPremium) {
            return { ok: false, reason: 'not-premium' };
        }
        await this.syncTable('programs', session.user.id, { targetIds: programIds });
        return { ok: true };
    },

    /**
     * 하루 1회로 제한된 수동 동기화를 수행합니다.
     */
    async syncManualOncePerDay(): Promise<{ ok: boolean; reason?: string; remainingMs?: number }> {
        const status = await getManualSyncStatus();
        if (!status.allowed) {
            return { ok: false, reason: 'cooldown', remainingMs: status.remainingMs };
        }

        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            return { ok: false, reason: 'no-session' };
        }

        const isPremium = await this.checkPremiumStatus(session.user.id);
        if (!isPremium) {
            return { ok: false, reason: 'not-premium' };
        }

        await this.syncAll();
        await markManualSyncedNow();

        return { ok: true };
    },

    async getProgramDifferences(userId: string): Promise<{
        hasDiff: boolean;
        summary: string | null;
        popupMessage?: string | null;
        details: {
            remoteOnly: string[];
            localOnly: string[];
            changed: { id: string; name: string; summary?: string; details?: string[] }[];
            remotelyDeleted: string[];
        };
    }> {
        const [localPrograms, remoteResult] = await Promise.all([
            AppStorage.getPrograms(),
            supabase
                .from('programs')
                .select('id, data, updated_at, deleted_at')
                .eq('user_id', userId),
        ]);

        if (remoteResult.error) {
            throw remoteResult.error;
        }
        const remoteRows = remoteResult.data ?? [];
        const localMap = new Map<string, WorkoutProgram>();
        localPrograms.filter((program) => !isDefaultProgram(program)).forEach((program) => localMap.set(program.id, program));

        const activeRemote = new Map<string, WorkoutProgram>();
        remoteRows.forEach((row) => {
            if (row.deleted_at) {
                return;
            }
            const remoteProgram = (row.data ?? null) as WorkoutProgram | null;
            if (remoteProgram && !isDefaultProgram(remoteProgram)) {
                activeRemote.set(row.id, remoteProgram);
            }
        });

        const remoteOnly: string[] = [];
        const changed: { id: string; name: string; summary?: string; details?: string[] }[] = [];
        activeRemote.forEach((program, id) => {
            const local = localMap.get(id);
            if (!local) {
                remoteOnly.push(program.name ?? `ID:${id}`);
                return;
            }
            const diff = summarizeProgramDiff(local, program);
            if (diff.details.length > 0) {
                changed.push({
                    id,
                    name: program.name ?? local.name ?? `ID:${id}`,
                    summary: diff.summary,
                    details: diff.details,
                });
            }
        });

        const localOnly: string[] = [];
        localMap.forEach((program, id) => {
            if (!activeRemote.has(id)) {
                const isMarkedDeleted = remoteRows.some((row) => row.id === id && row.deleted_at);
                if (!isMarkedDeleted) {
                    localOnly.push(program.name ?? `ID:${id}`);
                }
            }
        });

        const remotelyDeleted: string[] = [];
        remoteRows.forEach((row) => {
            if (!row.deleted_at) {
                return;
            }
            const local = localMap.get(row.id);
            if (local) {
                remotelyDeleted.push(local.name ?? `ID:${row.id}`);
            }
        });

        const hasDiff = remoteOnly.length > 0 || localOnly.length > 0 || changed.length > 0 || remotelyDeleted.length > 0;
        const describe = (names: string[]): string | null => {
            if (names.length === 0) return null;
            if (names.length <= 3) return names.join(', ');
            const rest = names.length - 3;
            return `${names.slice(0, 3).join(', ')} 외 ${rest}개`;
        };
        const summaryParts: string[] = [];
        const remoteOnlySummary = describe(remoteOnly);
        if (remoteOnlySummary) {
            summaryParts.push(`클라우드에만 있는 프로그램: ${remoteOnlySummary}`);
        }
        const localOnlySummary = describe(localOnly);
        if (localOnlySummary) {
            summaryParts.push(`로컬에만 있는 프로그램: ${localOnlySummary}`);
        }
        if (changed.length > 0) {
            const lines = changed.slice(0, 3).map((item) => `- ${item.name}${item.summary ? `: ${item.summary}` : ''}`);
            if (changed.length > 3) {
                lines.push(`- ... 외 ${changed.length - 3}개`);
            }
            summaryParts.push(`내용이 다른 프로그램:\n${lines.join('\n')}`);
        }
        const deletedSummary = describe(remotelyDeleted);
        if (deletedSummary) {
            summaryParts.push(`클라우드에서 삭제된 프로그램: ${deletedSummary}`);
        }

        const summary = summaryParts.length > 0 ? summaryParts.join('\n') : null;

        return {
            hasDiff,
            summary,
            popupMessage: (() => {
                if (!hasDiff) return null;
                const parts: string[] = [];
                if (remoteOnlySummary) parts.push(`클라우드에만 있는 프로그램: ${remoteOnlySummary}`);
                if (localOnlySummary) parts.push(`로컬에만 있는 프로그램: ${localOnlySummary}`);
                if (deletedSummary) parts.push(`클라우드에서 삭제된 프로그램: ${deletedSummary}`);

                if (changed.length > 0) {
                    const maxPrograms = 2;
                    parts.push(`내용이 다른 프로그램 (최대 ${maxPrograms}개 표시):`);
                    changed.slice(0, maxPrograms).forEach((item) => {
                        const local = localMap.get(item.id);
                        const remote = activeRemote.get(item.id);
                        if (!local || !remote) {
                            parts.push(`\n[${item.name}]`);
                            parts.push(`- ${item.summary ?? '내용 변경'}`);
                            return;
                        }
                        parts.push(`\n[${item.name}]`);
                        formatProgramDiffForPopup(local, remote).slice(0, 10).forEach((line) => parts.push(line));
                    });
                    if (changed.length > maxPrograms) {
                        parts.push(`\n... 외 ${changed.length - maxPrograms}개 프로그램도 변경됨`);
                    }
                }
                return parts.length > 0 ? parts.join('\n') : summary;
            })(),
            details: {
                remoteOnly,
                localOnly,
                changed,
                remotelyDeleted,
            },
        };
    },

    async applyRemotePrograms(userId: string): Promise<void> {
        const { data, error } = await supabase
            .from('programs')
            .select('id, data, updated_at, deleted_at')
            .eq('user_id', userId)
            .is('deleted_at', null);

        if (error) {
            throw error;
        }

        const rows = (data ?? []).map((row: any) => ({
            id: row.id,
            data: row.data as WorkoutProgram,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
        })).filter((row) => !isDefaultProgram(row.data));
        await AppStorage.upsertFromSync('programs', rows);
        if (this.onProgramsSynced) {
            this.onProgramsSynced();
        }
    },

    /**
     * 선택 월만 동기화 (프리미엄 전용, 하루 3회, 최근 3개월까지만).
     */
    async syncMonth(
        month: Date,
        onProgress?: (value: number, label?: string) => void
    ): Promise<{ ok: boolean; reason?: string; remaining?: number }> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            return { ok: false, reason: 'no-session' };
        }
        const isPremium = await this.checkPremiumStatus(session.user.id);
        if (!isPremium) {
            return { ok: false, reason: 'not-premium' };
        }
        const limit = await canSyncMonthToday();
        if (!limit.allowed) {
            return { ok: false, reason: 'limit', remaining: limit.remaining };
        }

        const { start, end } = getMonthBounds(month);

        // 프로그램/프로필도 함께 동기화해 서버에 없을 때 업로드되도록 처리
        onProgress?.(0.1, '프로그램 동기화');
        await this.syncTable('programs', session.user.id);
        onProgress?.(0.3, '프로필 동기화');
        await this.syncTable('profile', session.user.id);
        onProgress?.(0.6, '운동 기록 동기화');
        await this.syncWorkoutLogsForRange(session.user.id, start, end);
        onProgress?.(1, '완료');

        await incrementMonthSyncCount();
        const after = await canSyncMonthToday();
        return { ok: true, remaining: after.remaining };
    },

    /**
     * 월 동기화 가능 횟수 상태를 반환합니다. (로컬 UI에서 버튼 활성/비활성 용)
     */
    async getMonthSyncStatus(): Promise<{ allowed: boolean; remaining: number }> {
        return canSyncMonthToday();
    },

    /**
     * 특정 테이블을 양방향 동기화합니다.
     */
    async syncTable(table: TableName, userId: string, options?: { targetIds?: string[] }): Promise<void> {
        // 1. Push: 로컬 변경사항을 서버로 업로드
        await this.pushLocalChanges(table, userId, options?.targetIds);

        // 2. Pull: 서버 변경사항을 로컬로 내려받기
        await this.pullRemoteChanges(table, userId);
    },

    async pushLocalChanges(table: TableName, userId: string, targetIds?: string[]): Promise<void> {
        let unsyncedData = await AppStorage.getUnsyncedData(table);

        if (table === 'workout_logs') {
            unsyncedData = unsyncedData.filter((row: any) => isWithinSyncWindow(row.logDate));
        }
        if (targetIds && targetIds.length > 0) {
            const targetSet = new Set(targetIds);
            unsyncedData = unsyncedData.filter((row: any) => targetSet.has(row.id));
        }

        if (table === 'programs' && unsyncedData.length > 0) {
            const excludedIds: string[] = [];
            const included = unsyncedData.filter((row: any) => {
                const program = safeParseProgram(row.data);
                const excluded = isDefaultProgram(program);
                if (excluded) {
                    excludedIds.push(row.id);
                }
                return !excluded;
            });
            if (excludedIds.length > 0) {
                await AppStorage.markAsSynced('programs', excludedIds);
            }
            unsyncedData = included;
        }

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

    async syncWorkoutLogsForRange(userId: string, startDate: string, endDate: string): Promise<void> {
        await this.pushWorkoutLogsForRange(userId, startDate, endDate);
        await this.pullWorkoutLogsForRange(userId, startDate, endDate);
    },

    async downloadAllWorkoutLogs(
        userId: string,
        onProgress?: (value: number, label?: string) => void
    ): Promise<{ ok: boolean; reason?: 'no-session' | 'not-premium' | 'limit' | 'failed'; total?: number }> {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.user) {
            return { ok: false, reason: 'no-session' };
        }
        const premium = await this.checkPremiumStatus(userId);
        if (!premium) {
            return { ok: false, reason: 'not-premium' };
        }

        const todayKey = getTodayKey();
        try {
            onProgress?.(0.02, '한도 확인');
            const { data: profileRow, error: profileError } = await supabase
                .from('profiles')
                .select('user_id, data, updated_at')
                .eq('user_id', userId)
                .single();
            if (profileError) {
                console.warn('[Sync] Failed to fetch profile usage', profileError);
            }

            const profileData = getProfileDataObject(profileRow);
            const existingUsage = parseFullDownloadUsage((profileData as any)[FULL_DOWNLOAD_USAGE_KEY]);
            const usage: FullDownloadUsage =
                existingUsage && existingUsage.date === todayKey
                    ? existingUsage
                    : { date: todayKey, count: 0 };

            if (usage.count >= FULL_DOWNLOAD_LIMIT_PER_DAY) {
                return { ok: false, reason: 'limit' };
            }

            onProgress?.(0.06, '기록 내려받기');
            const pageSize = 1000;
            let offset = 0;
            let totalPulled = 0;

            while (true) {
                const { data, error } = await supabase
                    .from('workout_logs')
                    .select('*')
                    .eq('user_id', userId)
                    .is('deleted_at', null)
                    .order('log_date', { ascending: false })
                    .range(offset, offset + pageSize - 1);

                if (error) {
                    console.error('[Sync] Failed to download workout logs page', error);
                    return { ok: false, reason: 'failed' };
                }

                const page = data ?? [];
                if (page.length === 0) {
                    break;
                }

                const rowsToUpsert = page.map((row: any) => ({
                    id: row.id,
                    programId: row.program_id,
                    dayId: row.day_id,
                    logDate: row.log_date,
                    status: row.status,
                    data: row.data,
                    updatedAt: row.updated_at,
                    deletedAt: row.deleted_at,
                }));

                await AppStorage.upsertFromSync('workout_logs', rowsToUpsert);

                totalPulled += page.length;
                offset += pageSize;
                onProgress?.(Math.min(0.92, 0.06 + Math.min(0.86, totalPulled / Math.max(1, totalPulled + pageSize))), `내려받는 중... (${totalPulled}개)`);

                if (page.length < pageSize) {
                    break;
                }
            }

            onProgress?.(0.95, '한도 기록');
            const nextUsage: FullDownloadUsage = { date: todayKey, count: usage.count + 1 };
            const nextProfileData = { ...profileData, [FULL_DOWNLOAD_USAGE_KEY]: nextUsage };
            const payload: any = {
                user_id: userId,
                data: nextProfileData,
                updated_at: Date.now(),
            };
            const { error: upsertError } = await supabase.from('profiles').upsert(payload, { onConflict: 'user_id' });
            if (upsertError) {
                console.warn('[Sync] Failed to record full download usage', upsertError);
            }

            onProgress?.(1, '완료');
            return { ok: true, total: totalPulled };
        } catch (error) {
            console.error('[Sync] downloadAllWorkoutLogs failed', error);
            return { ok: false, reason: 'failed' };
        }
    },

    async pushWorkoutLogsForRange(userId: string, startDate: string, endDate: string): Promise<void> {
        let unsyncedData = await AppStorage.getUnsyncedData('workout_logs');
        unsyncedData = unsyncedData.filter((row: any) => row.logDate >= startDate && row.logDate < endDate);
        if (unsyncedData.length === 0) return;

        for (const row of unsyncedData) {
            try {
                const payload: any = {
                    user_id: userId,
                    data: JSON.parse(row.data),
                    updated_at: row.updatedAt,
                    deleted_at: row.deletedAt,
                    synced_at: new Date().toISOString(),
                    id: row.id,
                    program_id: row.programId,
                    day_id: row.dayId,
                    log_date: row.logDate,
                    status: row.status,
                };
                const { error } = await supabase.from('workout_logs').upsert(payload);
                if (error) throw error;
                await AppStorage.markAsSynced('workout_logs', [row.id]);
            } catch (e) {
                console.error(`[Sync] Failed to push workout_logs row ${row.id}:`, e);
            }
        }
    },

    async pullWorkoutLogsForRange(userId: string, startDate: string, endDate: string): Promise<void> {
        const { data, error } = await supabase
            .from('workout_logs')
            .select('*')
            .eq('user_id', userId)
            .gte('log_date', startDate)
            .lt('log_date', endDate)
            .is('deleted_at', null);

        if (error) {
            console.error('[Sync] Failed to pull workout logs for range:', error);
            return;
        }
        if (!data || data.length === 0) return;

        const rowsToUpsert = data.map((row: any) => ({
            id: row.id,
            programId: row.program_id,
            dayId: row.day_id,
            logDate: row.log_date,
            status: row.status,
            data: row.data,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
        }));

        await AppStorage.upsertFromSync('workout_logs', rowsToUpsert);
    },

    async pullRemoteChanges(table: TableName, userId: string): Promise<void> {
        const lastSyncKey = `${LAST_SYNC_KEY_PREFIX}${table}`;
        const lastSyncTimeStr = await AsyncStorage.getItem(lastSyncKey);
        const lastSyncTime = lastSyncTimeStr ? parseInt(lastSyncTimeStr, 10) : 0;

        // Supabase 테이블 이름 매핑
        const remoteTableName = table === 'profile' ? 'profiles' : table;

        // 마지막 동기화 이후 변경된 데이터 조회
        let query = supabase
            .from(remoteTableName)
            .select('*')
            .eq('user_id', userId)
            .gt('updated_at', lastSyncTime); // updated_at은 bigint(milliseconds) 가정

        if (table === 'workout_logs') {
            query = query.gte('log_date', getSyncCutoffDateString()).is('deleted_at', null);
        } else if (table === 'programs') {
            query = query.is('deleted_at', null);
        }

        const { data, error } = await query;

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
                if (isDefaultProgram(row.data as WorkoutProgram | null)) {
                    return null;
                }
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
        }).filter(Boolean);

        // 로컬 DB 업데이트
        await AppStorage.upsertFromSync(table, rowsToUpsert);

        // 마지막 동기화 시간 업데이트 (가장 최신 updatedAt 사용)
        const maxUpdatedAt = Math.max(...data.map((d: any) => d.updated_at));
        await AsyncStorage.setItem(lastSyncKey, maxUpdatedAt.toString());

        if (table === 'programs' && this.onProgramsSynced) {
            this.onProgramsSynced();
        }
    }
};
