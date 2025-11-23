import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import type { WorkoutProgram } from '../../domain/entities/program';
import type { BodyProfile } from '../../domain/entities/profile';
import type { AccessibilitySettings } from '../../domain/entities/accessibility';
import type { WorkoutSessionLog } from '../../domain/entities/workoutLog';

const DB_NAME = 'daily-health.db';
const PROGRAMS_TABLE = 'programs';
const PROFILE_TABLE = 'profile';
const PREFERENCES_TABLE = 'preferences';
const WORKOUT_LOG_TABLE = 'workout_logs';

type ProgramRow = {
  id: string;
  data: string;
  updatedAt: number;
};

type ProfileRow = {
  id: string;
  data: string;
};

type WorkoutLogRow = {
  id: string;
  programId: string;
  dayId: string;
  logDate: string;
  status: string;
  updatedAt: number;
  data: string;
};

let database: SQLiteDatabase | null = null;

const getDb = (): SQLiteDatabase => {
  if (database) {
    return database;
  }
  database = openDatabaseSync(DB_NAME);
  database.execSync(
    `CREATE TABLE IF NOT EXISTS ${PROGRAMS_TABLE} (
      id TEXT PRIMARY KEY NOT NULL,
      data TEXT NOT NULL,
      updatedAt INTEGER NOT NULL
    )`
  );
  database.execSync(
    `CREATE TABLE IF NOT EXISTS ${PROFILE_TABLE} (
      id TEXT PRIMARY KEY NOT NULL,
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
      programId TEXT NOT NULL,
      dayId TEXT NOT NULL,
      logDate TEXT NOT NULL,
      status TEXT NOT NULL,
      updatedAt INTEGER NOT NULL,
      data TEXT NOT NULL
    )`
  );
  return database;
};

export const AppStorage = {
  init(): void {
    getDb();
  },

  async getPrograms(): Promise<WorkoutProgram[]> {
    const rows = await getDb().getAllAsync<ProgramRow>(`SELECT * FROM ${PROGRAMS_TABLE} ORDER BY updatedAt DESC`);
    return rows.map((row) => JSON.parse(row.data) as WorkoutProgram);
  },

  async saveProgram(program: WorkoutProgram): Promise<void> {
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${PROGRAMS_TABLE} (id, data, updatedAt) VALUES (?, ?, ?)`,
      [program.id, JSON.stringify(program), program.updatedAt]
    );
  },

  async deleteProgram(id: string): Promise<void> {
    await getDb().runAsync(`DELETE FROM ${PROGRAMS_TABLE} WHERE id = ?`, [id]);
  },

  async saveProfile(profile: BodyProfile): Promise<void> {
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${PROFILE_TABLE} (id, data) VALUES ('profile', ?)`,
      [JSON.stringify(profile)]
    );
  },

  async getProfile(): Promise<BodyProfile | null> {
    const row = await getDb().getFirstAsync<ProfileRow>(`SELECT * FROM ${PROFILE_TABLE} WHERE id = 'profile'`);
    return row ? (JSON.parse(row.data) as BodyProfile) : null;
  },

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

  async getWorkoutSessions(): Promise<WorkoutSessionLog[]> {
    const rows = await getDb().getAllAsync<WorkoutLogRow>(
      `SELECT * FROM ${WORKOUT_LOG_TABLE} ORDER BY updatedAt DESC`
    );
    return rows.map((row) => JSON.parse(row.data) as WorkoutSessionLog);
  },

  async saveWorkoutSession(session: WorkoutSessionLog): Promise<void> {
    const updatedAt = session.endedAt ?? Date.now();
    await getDb().runAsync(
      `INSERT OR REPLACE INTO ${WORKOUT_LOG_TABLE} (id, programId, dayId, logDate, status, updatedAt, data) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        session.id,
        session.programId,
        session.dayId,
        session.date,
        session.status,
        updatedAt,
        JSON.stringify(session),
      ]
    );
  },

  async deleteWorkoutSession(sessionId: string): Promise<void> {
    await getDb().runAsync(`DELETE FROM ${WORKOUT_LOG_TABLE} WHERE id = ?`, [sessionId]);
  },

  async getWorkoutSessionsByProgram(programId: string): Promise<WorkoutSessionLog[]> {
    const rows = await getDb().getAllAsync<WorkoutLogRow>(
      `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? ORDER BY logDate DESC`,
      [programId]
    );
    return rows.map((row) => JSON.parse(row.data) as WorkoutSessionLog);
  },

  async getWorkoutSessionByDate(
    programId: string,
    dayId: string,
    logDate: string
  ): Promise<WorkoutSessionLog | null> {
    const row = await getDb().getFirstAsync<WorkoutLogRow>(
      `SELECT * FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? AND dayId = ? AND logDate = ? LIMIT 1`,
      [programId, dayId, logDate]
    );
    return row ? (JSON.parse(row.data) as WorkoutSessionLog) : null;
  },

  async clearWorkoutSessions(): Promise<void> {
    await getDb().runAsync(`DELETE FROM ${WORKOUT_LOG_TABLE}`);
  },

  async deleteWorkoutSessionsBy(programId: string, dayId: string, logDate: string): Promise<void> {
    await getDb().runAsync(
      `DELETE FROM ${WORKOUT_LOG_TABLE} WHERE programId = ? AND dayId = ? AND logDate = ?`,
      [programId, dayId, logDate]
    );
  },
};
