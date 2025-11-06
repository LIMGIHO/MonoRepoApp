-- schema_user.sql: 사용자 데이터 스키마
PRAGMA journal_mode=WAL;

-- 유저 프로필 (로컬 저장, 단일 레코드)
CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY DEFAULT 1,
  user_id TEXT,
  email TEXT,
  name TEXT,
  score REAL DEFAULT 3.0,
  streak_days INTEGER DEFAULT 0,
  last_study_date TEXT,
  is_premium INTEGER DEFAULT 0,
  cloud_synced_at INTEGER,
  created_at INTEGER,
  updated_at INTEGER,
  CHECK (id = 1)
);

-- 데일리 추천 (로컬 생성/캐싱)
CREATE TABLE IF NOT EXISTS daily_recommendations (
  rec_date TEXT PRIMARY KEY,
  words TEXT NOT NULL,
  target_zipf REAL,
  created_at INTEGER
);

-- 학습 기록
CREATE TABLE IF NOT EXISTS learning_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  activity_type TEXT,
  is_correct INTEGER,
  study_date TEXT,
  created_at INTEGER
);

-- 학습한 단어
CREATE TABLE IF NOT EXISTS learned_words (
  word TEXT PRIMARY KEY,
  first_learned_at TEXT,
  last_reviewed_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_history_date ON learning_history(study_date);
CREATE INDEX IF NOT EXISTS idx_learned_date ON learned_words(last_reviewed_at);