// src/components/db/db.bootstrap.ts
import { openDatabaseSync } from 'expo-sqlite';
import { Asset } from 'expo-asset';
import * as FileSystem from 'expo-file-system';

const DB_NAME = 'user_data.db';
const REQUIRED_WORDS_VERSION = '2025.10.05-3'; // ✅ 버전 업
let _cachedDb: any = null;
let _initialized = false;

async function forceReloadAsset(): Promise<string> {
  console.log('🔄 [DB] Force reloading words.db asset...');
  
  const asset = Asset.fromModule(require('../../../assets/db/words.db'));
  
  // ✅ 캐시 완전히 무효화
  // @ts-ignore
  asset.downloaded = false;
  // @ts-ignore
  asset.downloading = false;
  // @ts-ignore  
  asset._downloadCallbacks = [];
  
  // ✅ 기존 캐시 파일 삭제 시도
  if (asset.localUri) {
    const localPath = asset.localUri.startsWith('file://') 
      ? asset.localUri.slice(7) 
      : asset.localUri;
    
    try {
      const info = await FileSystem.getInfoAsync(localPath);
      if (info.exists) {
        console.log('🗑️  [DB] Deleting cached asset:', localPath);
        await FileSystem.deleteAsync(localPath, { idempotent: true });
      }
    } catch (e) {
      console.warn('⚠️ [DB] Could not delete cache:', e);
    }
  }
  
  // ✅ 강제 재다운로드
  await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;
  if (!uri) throw new Error('Failed to download words.db');
  
  const path = uri.startsWith('file://') ? uri.slice(7) : uri;
  console.log('✅ [DB] Asset reloaded:', path);
  return path;
}

export async function ensureSeedOnce() {
  if (_initialized) return;

  const db = openDatabaseSync(DB_NAME);
  console.log('📁 [DB] Opening database:', DB_NAME);

  // 1) 사용자 테이블 생성
  await db.execAsync(`
    CREATE TABLE IF NOT EXISTS user_profile (
      id INTEGER PRIMARY KEY DEFAULT 1,
      user_id TEXT, email TEXT, name TEXT,
      score REAL DEFAULT 0,
      streak_days INTEGER DEFAULT 0,
      last_study_date TEXT,
      is_premium INTEGER DEFAULT 0,
      cloud_synced_at INTEGER,
      created_at INTEGER, updated_at INTEGER,
      CHECK (id = 1)
    );

    CREATE TABLE IF NOT EXISTS daily_recommendations (
      rec_date TEXT PRIMARY KEY,
      words TEXT NOT NULL,
      target_zipf REAL,
      created_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS learning_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      word TEXT NOT NULL,
      activity_type TEXT,
      is_correct INTEGER,
      study_date TEXT,
      created_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS learned_words (
      word TEXT PRIMARY KEY,
      first_learned_at TEXT,
      last_reviewed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS ad_daily_usage (
      usage_date TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER
    );

    CREATE INDEX IF NOT EXISTS idx_history_date ON learning_history(study_date);
    CREATE INDEX IF NOT EXISTS idx_learned_date ON learned_words(last_reviewed_at);
  `);

  // 2) words.db ATTACH (버전 체크 없이 단순화)
  try {
    const asset = Asset.fromModule(require('../../../assets/db/words.db'));
    await asset.downloadAsync();
    const uri = asset.localUri || asset.uri;
    if (!uri) throw new Error('words.db asset not found');
    
    const path = uri.startsWith('file://') ? uri.slice(7) : uri;
    const safePath = path.replace(/'/g, "''");
    
    // 기존 ATTACH 확인
    const dbs = await db.getAllAsync(
      "SELECT name FROM pragma_database_list WHERE name='words'"
    ) as Array<{name: string}>;
    
    if (dbs.length === 0) {
      await db.execAsync(`ATTACH DATABASE '${safePath}' AS words;`);
      console.log('✅ [DB] Attached words.db');
    } else {
      console.log('ℹ️  [DB] words.db already attached');
    }
    
    // 스키마 검증만
    const columns = await db.getAllAsync(
      'PRAGMA words.table_info(words_master)'
    ) as Array<{name: string}>;
    
    const hasRequired = ['zipf', 'is_ngsl', 'is_nawl'].every(
      col => columns.some(c => c.name === col)
    );
    
    if (!hasRequired) {
      throw new Error('words.db schema is invalid');
    }
    
    console.log('✅ [DB] Schema validated');
    _initialized = true;
    _cachedDb = db;
  } catch (error) {
    console.error('❌ [DB] Setup failed:', error);
    throw error;
  }
}

export function getDb() {
  if (!_cachedDb) {
    _cachedDb = openDatabaseSync(DB_NAME);
  }
  return _cachedDb;
}

// ✅ 개발 중 DB 리셋용
export async function resetDb() {
  console.log('🔄 [DB] Resetting...');
  _initialized = false;
  _cachedDb = null;
  await ensureSeedOnce();
}
