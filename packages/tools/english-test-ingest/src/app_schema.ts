// tools/ingest/src/app_schema.ts
import { openDb } from "./db.js";

const dbPath = process.argv[2] || "./tools/ingest/data/words.db";
const db = openDb(dbPath);

function alterTableSafe(sql: string) {
  try { db.exec(sql); } catch { /* 컬럼 존재 시 무시 */ }
}

db.exec("BEGIN");

/** 메타/버전 */
db.exec(`
CREATE TABLE IF NOT EXISTS app_meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
`);

/** words_master에 버전 컬럼(없으면) 추가 */
alterTableSafe(`ALTER TABLE words_master ADD COLUMN list_version INTEGER DEFAULT 1;`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_words_master_zipf ON words_master(zipf);`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_words_master_word ON words_master(word);`);

/** 사용자 (단일 사용자 앱이어도 확장성 위해 테이블화) */
db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
`);

/** 점수: 단순화 — 한 유저당 레코드 1개 */
db.exec(`
CREATE TABLE IF NOT EXISTS user_score (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  score REAL NOT NULL DEFAULT 0,              -- 누적 점수
  last_updated INTEGER NOT NULL
);
`);

/** 개별 단어 학습 상태(SRS 최소필드) */
db.exec(`
CREATE TABLE IF NOT EXISTS user_word (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  word TEXT NOT NULL,                         -- FK words_master(word)
  seen_count INTEGER NOT NULL DEFAULT 0,
  correct_count INTEGER NOT NULL DEFAULT 0,
  mastery REAL NOT NULL DEFAULT 0,            -- 0~1
  last_seen INTEGER,
  next_due INTEGER,                           -- 복습 예정 시각(epoch ms)
  interval_days REAL DEFAULT 0,               -- SRS 간격(일)
  ease REAL DEFAULT 2.5,                      -- SRS 파라미터(선택)
  PRIMARY KEY (user_id, word)
);
`);
db.exec(`CREATE INDEX IF NOT EXISTS idx_user_word_due ON user_word(user_id, next_due);`);

/** 데일리 추천 세션 헤더 */
db.exec(`
CREATE TABLE IF NOT EXISTS daily_session (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ymd TEXT NOT NULL,                          -- "YYYY-MM-DD" (사용자 타임존 기준)
  target_zipf REAL NOT NULL,
  main_quota INTEGER NOT NULL,                -- 기본 추천 개수
  bonus_quota INTEGER NOT NULL DEFAULT 0,     -- 광고 보상으로 열린 추가 개수
  generated_at INTEGER NOT NULL,
  UNIQUE (user_id, ymd)
);
`);

/** 데일리 추천 아이템(오늘 풀 목록) */
db.exec(`
CREATE TABLE IF NOT EXISTS daily_session_item (
  session_id INTEGER NOT NULL REFERENCES daily_session(id) ON DELETE CASCADE,
  word TEXT NOT NULL,
  is_review INTEGER NOT NULL DEFAULT 0,       -- 1=복습, 0=신규
  status TEXT NOT NULL DEFAULT 'pending',     -- 'pending' | 'done' | 'skipped'
  rank INTEGER,                               
  PRIMARY KEY (session_id, word)
);
`);

/** 광고 보상 카운터(서버용/로컬 캐시용) */
db.exec(`
CREATE TABLE IF NOT EXISTS ad_reward (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  ymd TEXT NOT NULL,
  granted_count INTEGER NOT NULL DEFAULT 0,   -- 오늘 받은 횟수
  last_granted_at INTEGER,
  PRIMARY KEY (user_id, ymd)
);
`);

db.exec("COMMIT");

console.log(`[schema] ensured on ${dbPath}`);

/**
 * 실행 - 터미널
 * pnpm tsx ./src/app_schema.ts ./data/words.db
 */



