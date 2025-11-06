-- apps/rn-app/assets/db/words.db 에 추가

-- 유저 프로필 (로컬 저장, 단일 레코드)
CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY DEFAULT 1,     -- 항상 1개만 존재
  user_id TEXT,                         -- 클라우드 연동시 Google sub
  email TEXT,                           -- 클라우드 연동시
  name TEXT,
  score REAL DEFAULT 3.0,               -- 초기값 3.0 (중급 수준)
  streak_days INTEGER DEFAULT 0,
  last_study_date TEXT,                 -- YYYY-MM-DD
  is_premium INTEGER DEFAULT 0,         -- 유료 여부
  cloud_synced_at INTEGER,              -- 마지막 동기화 시각
  created_at INTEGER,
  updated_at INTEGER,
  CHECK (id = 1)                        -- 단일 레코드 강제
);

-- 데일리 추천 (로컬 생성/캐싱)
CREATE TABLE IF NOT EXISTS daily_recommendations (
  rec_date TEXT PRIMARY KEY,            -- YYYY-MM-DD
  words TEXT NOT NULL,                  -- JSON: ["word1","word2",...]
  target_zipf REAL,
  created_at INTEGER
);

-- 학습 기록 (로컬 저장)
CREATE TABLE IF NOT EXISTS learning_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  word TEXT NOT NULL,
  activity_type TEXT,                   -- 'study' | 'quiz'
  is_correct INTEGER,                   -- 퀴즈의 경우
  study_date TEXT,                      -- YYYY-MM-DD
  created_at INTEGER
);

-- 학습한 단어 (중복 제외용 빠른 조회)
CREATE TABLE IF NOT EXISTS learned_words (
  word TEXT PRIMARY KEY,
  first_learned_at TEXT,                -- YYYY-MM-DD
  last_reviewed_at TEXT
);

CREATE TABLE IF NOT EXISTS ad_daily_usage (
  usage_date TEXT PRIMARY KEY,  -- 'YYYY-MM-DD' (KST)
  count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER
);


CREATE INDEX IF NOT EXISTS idx_history_date ON learning_history(study_date);
CREATE INDEX IF NOT EXISTS idx_learned_date ON learned_words(last_reviewed_at);