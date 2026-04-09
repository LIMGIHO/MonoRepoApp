import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import type { WorkoutProgram } from '../../domain/entities/program';
import type { BodyProfile } from '../../domain/entities/profile';
import type { AccessibilitySettings } from '../../domain/entities/accessibility';
import type { WorkoutSessionLog } from '../../domain/entities/workoutLog';

const workoutStatusRank = (status: unknown): number => {
  if (status === 'completed') return 3;
  if (status === 'aborted') return 2;
  if (status === 'in-progress') return 1;
  return 0;
};

const resolveWorkoutSessionSortTime = (dataJson: string, fallbackUpdatedAt: number): number => {
  try {
    const parsed = JSON.parse(dataJson) as Partial<WorkoutSessionLog> | null;
    const endedAt = typeof parsed?.endedAt === 'number' ? parsed.endedAt : null;
    const startedAt = typeof parsed?.startedAt === 'number' ? parsed.startedAt : null;
    return endedAt ?? startedAt ?? fallbackUpdatedAt;
  } catch {
    return fallbackUpdatedAt;
  }
};

const DB_NAME = 'daily-health.db';
const PROGRAMS_TABLE = 'programs';
const PROFILE_TABLE = 'profile';
const PREFERENCES_TABLE = 'preferences';
const WORKOUT_LOG_TABLE = 'workout_logs';

type ProgramRow = {
  id: string;
  userId?: string | null;
  data: string;
  updatedAt: number;
};

type ProfileRow = {
  id: string;
  userId?: string | null;
  data: string;
};

type WorkoutLogRow = {
  id: string;
  userId?: string | null;
  programId: string;
  dayId: string;
  logDate: string;
  status: string;
  updatedAt: number;
  data: string;
};

type WorkoutLogSyncRow = {
  id: string;
  logDate: string;
  isSynced?: number;
};

let database: SQLiteDatabase | null = null;

const getDb = (): SQLiteDatabase => {
  if (database) {
    return database;
  }
  database = openDatabaseSync(DB_NAME);

  // 1. 기본 테이블 생성
  database.execSync(
    `CREATE TABLE IF NOT EXISTS ${PROGRAMS_TABLE} (
      id TEXT PRIMARY KEY NOT NULL,
      userId TEXT,
      data TEXT NOT NULL,
      updatedAt INTEGER NOT NULL
    )`
  );
  database.execSync(
    `CREATE TABLE IF NOT EXISTS ${PROFILE_TABLE} (
      id TEXT PRIMARY KEY NOT NULL,
      userId TEXT,
      data TEXT NOT NULL
    )`
  );
  database.execSync(
    `CREATE TABLE IF NOT EXISTS ${PREFERENCES_TABLE} (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    )`
  );
  database.execSync(
    `CREATE TABLE IF NOT EXISTS ${WORKOUT_LOG_TABLE} (
      id TEXT PRIMARY KEY NOT NULL,
      userId TEXT,
      programId TEXT NOT NULL,
      dayId TEXT NOT NULL,
      logDate TEXT NOT NULL,
      status TEXT NOT NULL,
      updatedAt INTEGER NOT NULL,
      data TEXT NOT NULL
    )`
  );

  // 2. 마이그레이션: 동기화용 컬럼 추가 (isSynced, deletedAt)
  // 이미 존재하는 경우 에러가 발생할 수 있으므로 try-catch로 감쌉니다.
  const tablesToSync = [PROGRAMS_TABLE, PROFILE_TABLE, WORKOUT_LOG_TABLE];

  tablesToSync.forEach((table) => {
    try {
      database?.execSync(`ALTER TABLE ${table} ADD COLUMN isSynced INTEGER DEFAULT 0`);
    } catch (e) {
      // ignore if column exists
    }
    try {
      database?.execSync(`ALTER TABLE ${table} ADD COLUMN deletedAt INTEGER`);
    } catch (e) {
      // ignore if column exists
    }
    try {
      database?.execSync(`ALTER TABLE ${table} ADD COLUMN userId TEXT`);
    } catch (e) {
      // ignore if column exists
    }
  });

  return database;
};

export const AppStorage = {
  init(): void {
    getDb();
  },

  // --- Programs ---

  async getPrograms(userId?: string | null): Promise<WorkoutProgram[]> {
    if (userId) {
      await getDb().runAsync(
        `UPDATE ${PROGRAMS_TABLE} SET userId = ? WHERE userId IS NULL`,
        [userId]
      );
      if (userId !== 'local') {
        await getDb().runAsync(
          `UPDATE ${PROGRAMS_TABLE}
           SET userId = ?
           WHERE deletedAt IS NULL
             AND userId = 'local'
             AND id NOT IN (
               SELECT id FROM ${PROGRAMS_TABLE} WHERE userId = ?
             )`,
          [userId, userId]
        );
      }
    }
    // Soft Delete된 항목 제외
    const rows = await getDb().getAllAsync<ProgramRow>(
      userId
        ? `SELECT * FROM ${PROGRAMS_TABLE} WHERE deletedAt IS NULL AND userId = ? ORDER BY updatedAt DESC`
        : `SELECT * FROM ${PROGRAMS_TABLE} WHERE deletedAt IS NULL ORDER BY updatedAt DESC`,
      userId ? [userId] : []
    );
    return rows.map((row) => JSON.parse(row.data) as WorkoutProgram);
  },

  async saveProgram(program: WorkoutProgram, userId?: string | null): Promise<void> {
    // 저장 시 isSynced=0, deletedAt=NULL (복구 포함)
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${PROGRAMS_TABLE} (id, userId, data, updatedAt, isSynced, deletedAt) VALUES (?, ?, ?, ?, 0, NULL)`,
      [program.id, userId ?? null, JSON.stringify(program), program.updatedAt]
    );
  },

  async deleteProgram(id: string, userId?: string | null): Promise<void> {
    // Soft Delete: deletedAt 설정, isSynced=0 (서버에 삭제 전파 필요)
    const now = Date.now();
    await getDb().runAsync(
      userId
        ? `UPDATE ${PROGRAMS_TABLE} SET deletedAt = ?, isSynced = 0, updatedAt = ? WHERE id = ? AND userId = ?`
        : `UPDATE ${PROGRAMS_TABLE} SET deletedAt = ?, isSynced = 0, updatedAt = ? WHERE id = ?`,
      userId ? [now, now, id, userId] : [now, now, id]
    );
  },

  // --- Preferences (key-value) ---
  async getPreference(key: string): Promise<string | null> {
    const row = await getDb().getFirstAsync<{ value: string }>(
      `SELECT value FROM ${PREFERENCES_TABLE} WHERE key = ?`,
      [key]
    );
    return row?.value ?? null;
  },

  async setPreference(key: string, value: string): Promise<void> {
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${PREFERENCES_TABLE} (key, value) VALUES (?, ?)`,
      [key, value]
    );
  },

  // --- Profile ---

  async saveProfile(profile: BodyProfile, userId?: string | null): Promise<void> {
    const profileId = userId ?? 'profile';
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${PROFILE_TABLE} (id, userId, data, isSynced, deletedAt) VALUES (?, ?, ?, 0, NULL)`,
      [profileId, userId ?? null, JSON.stringify(profile)]
    );
  },

  async getProfile(userId?: string | null): Promise<BodyProfile | null> {
    if (userId) {
      const existing = await getDb().getFirstAsync<ProfileRow>(
        `SELECT * FROM ${PROFILE_TABLE} WHERE id = ? AND deletedAt IS NULL`,
        [userId]
      );
      if (existing) {
        return JSON.parse(existing.data) as BodyProfile;
      }

      const legacy = await getDb().getFirstAsync<ProfileRow>(
        `SELECT * FROM ${PROFILE_TABLE} WHERE id = 'profile' AND deletedAt IS NULL`
      );
      if (legacy) {
        await getDb().runAsync(
          `UPDATE ${PROFILE_TABLE} SET id = ?, userId = ? WHERE id = 'profile'`,
          [userId, userId]
        );
        return JSON.parse(legacy.data) as BodyProfile;
      }
      return null;
    }

    const row = await getDb().getFirstAsync<ProfileRow>(
      `SELECT * FROM ${PROFILE_TABLE} WHERE id = 'profile' AND deletedAt IS NULL`
    );
    return row ? (JSON.parse(row.data) as BodyProfile) : null;
  },

  // --- Preferences (로컬 전용 유지) ---

  async saveAccessibility(settings: AccessibilitySettings): Promise<void> {
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${PREFERENCES_TABLE} (key, value) VALUES ('accessibility', ?)`,
      [JSON.stringify(settings)]
    );
  },

  async getAccessibility(): Promise<AccessibilitySettings | null> {
    const row = await getDb().getFirstAsync<{ key: string; value: string }>(
      `SELECT * FROM ${PREFERENCES_TABLE} WHERE key = 'accessibility'`
    );
    return row ? (JSON.parse(row.value) as AccessibilitySettings) : null;
  },

  // --- Workout Logs ---

  async getWorkoutSessions(userId?: string | null): Promise<WorkoutSessionLog[]> {
    if (userId) {
      await getDb().runAsync(
        `UPDATE ${WORKOUT_LOG_TABLE} SET userId = ? WHERE userId IS NULL`,
        [userId]
      );
    }
    const rows = await getDb().getAllAsync<WorkoutLogRow>(
      userId
        ? `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL AND userId = ? ORDER BY updatedAt DESC`
        : `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL ORDER BY updatedAt DESC`,
      userId ? [userId] : []
    );
    return rows.map((row) => {
      const parsed = JSON.parse(row.data) as WorkoutSessionLog;
      const normalizedDate = typeof row.logDate === 'string' ? row.logDate.slice(0, 10) : row.logDate;
      return {
        ...parsed,
        programId: parsed.programId ?? row.programId,
        dayId: parsed.dayId ?? row.dayId,
        date: normalizedDate,
        status: (parsed.status as any) ?? row.status,
      };
    });
  },

  async saveWorkoutSession(session: WorkoutSessionLog, userId?: string | null): Promise<void> {
    const now = Date.now();
    const updatedAt = session.endedAt ?? now;

    // 업로드된 기록을 다시 수정하면 isSynced를 풀고 동기화 대상이 되도록 처리
    const existing = await getDb().getFirstAsync<{ isSynced?: number }>(
      userId
        ? `SELECT isSynced FROM ${WORKOUT_LOG_TABLE} WHERE id = ? AND userId = ? LIMIT 1`
        : `SELECT isSynced FROM ${WORKOUT_LOG_TABLE} WHERE id = ? LIMIT 1`,
      userId ? [session.id, userId] : [session.id]
    );
    const effectiveUpdatedAt = existing?.isSynced === 1 ? now : updatedAt;

    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${WORKOUT_LOG_TABLE} (id, userId, programId, dayId, logDate, status, updatedAt, data, isSynced, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, NULL)`,
      [
        session.id,
        userId ?? null,
        session.programId,
        session.dayId,
        session.date,
        session.status,
        effectiveUpdatedAt,
        JSON.stringify(session),
      ]
    );

    // Enforce single session per date in local DB (prevents stale synced rows from affecting UI).
    await getDb().runAsync(
      userId
        ? `DELETE FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL AND userId = ? AND logDate = ? AND id != ?`
        : `DELETE FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL AND logDate = ? AND id != ?`,
      userId ? [userId, session.date, session.id] : [session.date, session.id]
    );
  },

  async deleteWorkoutSession(sessionId: string, userId?: string | null): Promise<void> {
    const now = Date.now();
    await getDb().runAsync(
      userId
        ? `UPDATE ${WORKOUT_LOG_TABLE} SET deletedAt = ?, isSynced = 0, updatedAt = ? WHERE id = ? AND userId = ?`
        : `UPDATE ${WORKOUT_LOG_TABLE} SET deletedAt = ?, isSynced = 0, updatedAt = ? WHERE id = ?`,
      userId ? [now, now, sessionId, userId] : [now, now, sessionId]
    );
  },

  async getWorkoutSessionsByProgram(programId: string, userId?: string | null): Promise<WorkoutSessionLog[]> {
    if (userId) {
      await getDb().runAsync(
        `UPDATE ${WORKOUT_LOG_TABLE} SET userId = ? WHERE userId IS NULL`,
        [userId]
      );
    }
    const rows = await getDb().getAllAsync<WorkoutLogRow>(
      userId
        ? `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? AND deletedAt IS NULL AND userId = ? ORDER BY logDate DESC`
        : `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? AND deletedAt IS NULL ORDER BY logDate DESC`,
      userId ? [programId, userId] : [programId]
    );
    return rows.map((row) => {
      const parsed = JSON.parse(row.data) as WorkoutSessionLog;
      const normalizedDate = typeof row.logDate === 'string' ? row.logDate.slice(0, 10) : row.logDate;
      return {
        ...parsed,
        programId: parsed.programId ?? row.programId,
        dayId: parsed.dayId ?? row.dayId,
        date: normalizedDate,
        status: (parsed.status as any) ?? row.status,
      };
    });
  },

  async getWorkoutSessionByDate(
    programId: string,
    dayId: string,
    logDate: string,
    userId?: string | null
  ): Promise<WorkoutSessionLog | null> {
    if (userId) {
      await getDb().runAsync(
        `UPDATE ${WORKOUT_LOG_TABLE} SET userId = ? WHERE userId IS NULL`,
        [userId]
      );
    }
    const row = await getDb().getFirstAsync<WorkoutLogRow>(
      userId
        ? `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? AND dayId = ? AND logDate = ? AND deletedAt IS NULL AND userId = ? LIMIT 1`
        : `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? AND dayId = ? AND logDate = ? AND deletedAt IS NULL LIMIT 1`,
      userId ? [programId, dayId, logDate, userId] : [programId, dayId, logDate]
    );
    if (!row) {
      return null;
    }
    const parsed = JSON.parse(row.data) as WorkoutSessionLog;
    const normalizedDate = typeof row.logDate === 'string' ? row.logDate.slice(0, 10) : row.logDate;
    return {
      ...parsed,
      programId: parsed.programId ?? row.programId,
      dayId: parsed.dayId ?? row.dayId,
      date: normalizedDate,
      status: (parsed.status as any) ?? row.status,
    };
  },

  async clearWorkoutSessions(userId?: string | null): Promise<void> {
    // 전체 삭제도 Soft Delete 처리 (주의: 데이터가 많으면 성능 이슈 가능성 있음)
    // 하지만 clearWorkoutSessions는 보통 디버그용이므로 Hard Delete 유지하거나,
    // 유저 기능이라면 Soft Delete 해야 함. 여기서는 Hard Delete 유지 (기존 동작) 하되
    // 동기화 관점에서는 전체 삭제를 전파하기 어려우므로 주의 필요.
    // 일단 기존 로직 유지 (Hard Delete) - 동기화 시 로컬 데이터가 다 사라지면 서버 데이터가 다시 내려올 수 있음.
    // *동기화 환경에서는 clearAll 같은 기능은 신중해야 합니다.*
    await getDb().runAsync(
      userId
        ? `DELETE FROM ${WORKOUT_LOG_TABLE} WHERE userId = ?`
        : `DELETE FROM ${WORKOUT_LOG_TABLE}`,
      userId ? [userId] : []
    );
  },

  async deleteWorkoutSessionsBy(programId: string, dayId: string, logDate: string, userId?: string | null): Promise<void> {
    const now = Date.now();
    await getDb().runAsync(
      userId
        ? `UPDATE ${WORKOUT_LOG_TABLE} SET deletedAt = ?, isSynced = 0, updatedAt = ? WHERE programId = ? AND dayId = ? AND logDate = ? AND userId = ?`
        : `UPDATE ${WORKOUT_LOG_TABLE} SET deletedAt = ?, isSynced = 0, updatedAt = ? WHERE programId = ? AND dayId = ? AND logDate = ?`,
      userId ? [now, now, programId, dayId, logDate, userId] : [now, now, programId, dayId, logDate]
    );
  },

  async getWorkoutSessionSyncFlags(userId?: string | null): Promise<Array<{ id: string; logDate: string; isSynced: boolean }>> {
    const rows = await getDb().getAllAsync<WorkoutLogSyncRow>(
      userId
        ? `SELECT id, logDate, isSynced FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL AND userId = ?`
        : `SELECT id, logDate, isSynced FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL`,
      userId ? [userId] : []
    );
    return rows.map((row) => ({ id: row.id, logDate: row.logDate, isSynced: row.isSynced === 1 }));
  },

  // --- Sync Helpers ---

  /**
   * 동기화되지 않은 데이터(생성/수정/삭제)를 가져옵니다.
   */
  async getUnsyncedData(table: 'programs' | 'profile' | 'workout_logs', userId?: string | null): Promise<any[]> {
    // table 이름 매핑
    let tableName = '';
    if (table === 'programs') tableName = PROGRAMS_TABLE;
    else if (table === 'profile') tableName = PROFILE_TABLE;
    else if (table === 'workout_logs') tableName = WORKOUT_LOG_TABLE;
    else return [];

    if (userId) {
      await getDb().runAsync(
        `UPDATE ${tableName} SET userId = ? WHERE userId IS NULL`,
        [userId]
      );
    }

    return await getDb().getAllAsync(
      userId
        ? `SELECT * FROM ${tableName} WHERE isSynced = 0 AND userId = ?`
        : `SELECT * FROM ${tableName} WHERE isSynced = 0`,
      userId ? [userId] : []
    );
  },

  /**
   * 데이터 동기화 완료 처리 (isSynced = 1)
   */
  async markAsSynced(table: 'programs' | 'profile' | 'workout_logs', ids: string[], userId?: string | null): Promise<void> {
    if (ids.length === 0) return;

    let tableName = '';
    if (table === 'programs') tableName = PROGRAMS_TABLE;
    else if (table === 'profile') tableName = PROFILE_TABLE;
    else if (table === 'workout_logs') tableName = WORKOUT_LOG_TABLE;
    else return;

    const placeholders = ids.map(() => '?').join(',');
    await getDb().runAsync(
      userId
        ? `UPDATE ${tableName} SET isSynced = 1 WHERE id IN (${placeholders}) AND userId = ?`
        : `UPDATE ${tableName} SET isSynced = 1 WHERE id IN (${placeholders})`,
      userId ? [...ids, userId] : ids
    );
  },

  /**
   * 서버에서 가져온 최신 데이터로 로컬 DB를 업데이트합니다.
   * (서버 데이터가 더 최신일 때 호출)
   */
  async upsertFromSync(table: 'programs' | 'profile' | 'workout_logs', rows: any[], userId?: string | null): Promise<void> {
    if (rows.length === 0) return;

    // 각 테이블별로 쿼리가 다르므로 분기 처리
    for (const row of rows) {
      // 서버에서 온 데이터는 이미 동기화된 상태이므로 isSynced = 1
      if (table === 'programs') {
        await getDb().runAsync(
          `INSERT OR REPLACE INTO ${PROGRAMS_TABLE} (id, userId, data, updatedAt, isSynced, deletedAt) VALUES (?, ?, ?, ?, 1, ?)`,
          [row.id, userId ?? row.userId ?? null, JSON.stringify(row.data), row.updatedAt, row.deletedAt]
        );
      } else if (table === 'profile') {
        const profileId = userId ?? row.userId ?? 'profile';
        await getDb().runAsync(
          `INSERT OR REPLACE INTO ${PROFILE_TABLE} (id, userId, data, isSynced, deletedAt) VALUES (?, ?, ?, 1, ?)`,
          [profileId, userId ?? row.userId ?? null, JSON.stringify(row.data), row.deletedAt]
        );
      } else if (table === 'workout_logs') {
        const normalizedLogDate =
          typeof row.logDate === 'string' ? row.logDate.slice(0, 10) : row.logDate;
        const rawData = row.data && typeof row.data === 'object' ? row.data : {};
        const normalizedData = {
          ...rawData,
          id: row.id ?? (rawData as any).id,
          programId: row.programId ?? (rawData as any).programId,
          dayId: row.dayId ?? (rawData as any).dayId,
          date: normalizedLogDate,
          status: row.status ?? (rawData as any).status,
        };
        await getDb().runAsync(
          `INSERT OR REPLACE INTO ${WORKOUT_LOG_TABLE} (id, userId, programId, dayId, logDate, status, updatedAt, data, isSynced, deletedAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          [
            row.id,
            userId ?? row.userId ?? null,
            row.programId,
            row.dayId,
            normalizedLogDate,
            row.status,
            row.updatedAt,
            JSON.stringify(normalizedData),
            row.deletedAt,
          ]
        );
      }
    }

    if (table === 'workout_logs') {
      // 같은 날짜에 여러 세션이 들어오는 경우(클라우드/가져오기 등), 로컬 DB에서 1개만 유지합니다.
      const existingRows = await getDb().getAllAsync<{
        id: string;
        logDate: string;
        status: string | null;
        updatedAt: number;
        data: string;
      }>(
        userId
          ? `SELECT id, logDate, status, updatedAt, data FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL AND userId = ? ORDER BY logDate DESC, updatedAt DESC`
          : `SELECT id, logDate, status, updatedAt, data FROM ${WORKOUT_LOG_TABLE} WHERE deletedAt IS NULL ORDER BY logDate DESC, updatedAt DESC`,
        userId ? [userId] : []
      );

      const winnerByDate = new Map<string, { id: string; rank: number; time: number }>();
      const losers: string[] = [];

      existingRows.forEach((row) => {
        const dateKey = typeof row.logDate === 'string' ? row.logDate.slice(0, 10) : row.logDate;
        const rank = workoutStatusRank(row.status);
        const time = resolveWorkoutSessionSortTime(row.data, row.updatedAt);
        const current = winnerByDate.get(dateKey);
        if (!current) {
          winnerByDate.set(dateKey, { id: row.id, rank, time });
          return;
        }
        const shouldReplace = rank > current.rank || (rank === current.rank && time > current.time);
        if (shouldReplace) {
          losers.push(current.id);
          winnerByDate.set(dateKey, { id: row.id, rank, time });
        } else {
          losers.push(row.id);
        }
      });

      const uniqueLosers = Array.from(new Set(losers));
      if (uniqueLosers.length > 0) {
        const placeholders = uniqueLosers.map(() => '?').join(',');
        await getDb().runAsync(
          userId
            ? `DELETE FROM ${WORKOUT_LOG_TABLE} WHERE id IN (${placeholders}) AND userId = ?`
            : `DELETE FROM ${WORKOUT_LOG_TABLE} WHERE id IN (${placeholders})`,
          userId ? [...uniqueLosers, userId] : uniqueLosers
        );
      }
    }
  },

  // --- Blocking & Reporting ---
  async getBlockedUserIds(): Promise<string[]> {
    const raw = await this.getPreference('blocked_users');
    try {
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  async getBlockedUserNicknames(): Promise<Record<string, string>> {
    const raw = await this.getPreference('blocked_users_map');
    try {
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  },

  async addBlockedUserId(userId: string, nickname?: string): Promise<void> {
    const current = await this.getBlockedUserIds();
    if (!current.includes(userId)) {
      const next = [...current, userId];
      await this.setPreference('blocked_users', JSON.stringify(next));
    }

    if (nickname) {
      const map = await this.getBlockedUserNicknames();
      map[userId] = nickname;
      await this.setPreference('blocked_users_map', JSON.stringify(map));
    }
  },

  async removeBlockedUserId(userId: string): Promise<void> {
    const current = await this.getBlockedUserIds();
    const nextIds = current.filter((id) => id !== userId);
    await this.setPreference('blocked_users', JSON.stringify(nextIds));

    const map = await this.getBlockedUserNicknames();
    if (map[userId]) {
      delete map[userId];
      await this.setPreference('blocked_users_map', JSON.stringify(map));
    }
  },

  async getReportedPostIds(): Promise<string[]> {
    const raw = await this.getPreference('reported_posts');
    try {
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  },

  async addReportedPostId(postId: string): Promise<void> {
    const current = await this.getReportedPostIds();
    if (!current.includes(postId)) {
      const next = [...current, postId];
      await this.setPreference('reported_posts', JSON.stringify(next));
    }
  },

  async removeReportedPostId(postId: string): Promise<void> {
    const current = await this.getReportedPostIds();
    const next = current.filter((id) => id !== postId);
    await this.setPreference('reported_posts', JSON.stringify(next));
  },

  async getDailyReportCount(): Promise<number> {
    const today = new Date().toISOString().split('T')[0];
    const raw = await this.getPreference(`report_count_${today}`);
    return raw ? parseInt(raw, 10) : 0;
  },

  async incrementDailyReportCount(): Promise<number> {
    const today = new Date().toISOString().split('T')[0];
    const current = await this.getDailyReportCount();
    const next = current + 1;
    await this.setPreference(`report_count_${today}`, String(next));
    return next;
  }
};
