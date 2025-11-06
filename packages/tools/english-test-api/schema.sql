
-- 1) 데일리 캘린더(시드)
CREATE TABLE IF NOT EXISTS daily_words (
  date TEXT PRIMARY KEY,      -- YYYY-MM-DD
  word TEXT NOT NULL,
  pos TEXT,
  gloss_short TEXT,
  source TEXT NOT NULL DEFAULT 'own',
  url TEXT,
  created_at INTEGER,         -- 최초 생성 시각(ms)
  updated_at INTEGER          -- 마지막 변경 시각(ms)
);

CREATE INDEX IF NOT EXISTS idx_daily_words_date ON daily_words(date);
CREATE INDEX IF NOT EXISTS idx_daily_words_updated_at ON daily_words(updated_at);

-- 2) 사전(다국어 보강: 선택)
--   aen: 영어 정의/예문/발음, ko: 한국어 의미/예문.
--   word를 FK로 묶되, 언어별 분리로 확장성↑
CREATE TABLE IF NOT EXISTS dict_aen (
  word TEXT PRIMARY KEY,
  def TEXT,          -- EN 정의(여러 뜻은 
 또는 JSON)
  examples TEXT,     -- 예문(EN)
  ipa_uk TEXT,
  ipa_us TEXT,
  audio_uk TEXT,
  audio_us TEXT,
  updatedAt INTEGER
);
CREATE TABLE IF NOT EXISTS dict_ko (
  word TEXT PRIMARY KEY,
  meanings TEXT,     -- 한국어 의미(여러 뜻 JSON)
  examples TEXT,     -- 예문(KO)
  updatedAt INTEGER
);

-- 3) 사용자 진행/노출 이력
CREATE TABLE IF NOT EXISTS user_seen (
  date TEXT,
  word TEXT,
  seenAt INTEGER,
  PRIMARY KEY(date, word)
);
CREATE INDEX IF NOT EXISTS idx_user_seen_word ON user_seen(word);

-- 4) 일일 보상 한도/소진(레저)
--   daily_allowance: 오늘 쓸 수 있는 잔여 슬롯 관리(기본1 + 보상 누적)
CREATE TABLE IF NOT EXISTS reward_ledger (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ymd TEXT NOT NULL,              -- YYYY-MM-DD
  type TEXT NOT NULL,             -- 'base' | 'ad' | 'bonus' | 'carry'
  amount INTEGER NOT NULL,        -- +10, +6, -1(소진) 등
  createdAt INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reward_ledger_ymd ON reward_ledger(ymd);

-- 5) 광고 이벤트 로깅(품질/남용 방지)
CREATE TABLE IF NOT EXISTS ad_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ymd TEXT NOT NULL,
  event TEXT NOT NULL,            -- start|complete|reward_grant
  adUnit TEXT,
  value INTEGER,                  -- 보상 수량
  createdAt INTEGER NOT NULL
);

-- 6) 설정/버전
CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY,
  value TEXT
);
INSERT OR REPLACE INTO meta(key, value) VALUES ('asset_version', '2025-09-27-1');