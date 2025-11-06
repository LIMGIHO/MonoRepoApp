-- sql/schema.sql
-- 새 DB를 처음 생성할 때 사용하는 전체 스키마

PRAGMA foreign_keys = ON;

-- 핵심 단어 마스터
CREATE TABLE IF NOT EXISTS words_master (
  word        TEXT PRIMARY KEY,            -- 표제어(정규화)
  lemma       TEXT,                        -- 표제어의 기본형(동일하면 그대로)
  pos         TEXT,                        -- 품사(옵션)
  zipf        REAL,                        -- wordfreq Zipf 점수
  source_tags TEXT,                        -- "wordfreq,ngsl,..." 식의 태그(참고용)
  is_lemma    INTEGER DEFAULT 1,           -- 1이면 기본형
  flags       JSON,                        -- 확장용 메타(JSON 텍스트)
  is_ngsl     INTEGER NOT NULL DEFAULT 0,  -- NGSL 포함 플래그
  is_nawl     INTEGER NOT NULL DEFAULT 0,  -- NAWL 포함 플래그
  is_stop     INTEGER NOT NULL DEFAULT 0,  -- 사용여부(0:사용, 1:미사용)
  created_at  INTEGER,                     -- epoch ms
  updated_at  INTEGER                      -- epoch ms
);

-- 사전(영문 정의)
CREATE TABLE IF NOT EXISTS dict_en (
  word     TEXT,
  sense_id TEXT,
  pos      TEXT,
  def      TEXT,
  example  TEXT,
  source   TEXT,
  license  TEXT,
  priority INTEGER DEFAULT 5,
  PRIMARY KEY(word, sense_id, source)
);

-- 사전(한글 뜻)
CREATE TABLE IF NOT EXISTS dict_ko (
  word     TEXT,
  sense_id TEXT,
  pos      TEXT,
  gloss    TEXT,
  example  TEXT,
  source   TEXT,
  license  TEXT,
  priority INTEGER DEFAULT 5,
  PRIMARY KEY(word, sense_id, source)
);

-- 출처/라이선스 메타
CREATE TABLE IF NOT EXISTS sources (
  id          TEXT PRIMARY KEY,  -- 'wiktextract', 'omw-1.4-ko' 등
  name        TEXT,
  url         TEXT,
  license     TEXT,
  license_url TEXT,
  attribution TEXT,
  notes       TEXT
);

-- 발음 테이블 (CMU + Wiktionary IPA 겸용)
CREATE TABLE IF NOT EXISTS pron (
  word      TEXT    NOT NULL,                 -- 표제어 (words_master.word와 JOIN)
  ipa       TEXT    NOT NULL,                 -- IPA 문자열 (CMU는 변환 후/또는 빈 문자열 허용)
  variety   TEXT    NOT NULL DEFAULT '',      -- 'US' | 'UK' | 지역 코드 | ''(미지정)
  phonemes  TEXT,                              -- 선택: CMU ARPABET 그대로 저장 (예: 'HH AH0 L OW1')
  stress    TEXT,                              -- 선택: 강세 패턴 등 (CMU syllable 정보 등)
  audio_url TEXT,                              -- 선택: 위키/기타 오디오 링크
  source    TEXT    NOT NULL,                  -- 'cmudict' | 'wiktextract-en' 등
  license   TEXT,
  priority  INTEGER NOT NULL DEFAULT 5,        -- 낮을수록 우선
  PRIMARY KEY (word, ipa, source, variety)     -- ★ 표현식 금지 → 컬럼 그대로 사용
);

-- 조회 최적화(예시)
CREATE INDEX IF NOT EXISTS idx_pron_word ON pron(word, priority, variety);
CREATE INDEX IF NOT EXISTS idx_pron_source ON pron(source);


-- 🔎 추천/조회 최적화 인덱스
CREATE INDEX IF NOT EXISTS idx_words_zipf  ON words_master(zipf DESC);
CREATE INDEX IF NOT EXISTS idx_words_ngsl  ON words_master(is_ngsl, zipf DESC);
CREATE INDEX IF NOT EXISTS idx_words_nawl  ON words_master(is_nawl, zipf DESC);
CREATE INDEX IF NOT EXISTS idx_words_is_stop ON words_master(is_stop);
CREATE INDEX IF NOT EXISTS idx_words_core_zipf
  ON words_master(zipf DESC) WHERE is_ngsl=1 OR is_nawl=1;

CREATE INDEX IF NOT EXISTS idx_words_noncore_zipf
  ON words_master(zipf DESC) WHERE is_ngsl=0 AND is_nawl=0;



-- NGSL/NAWL 코어/비코어 후보 뷰
CREATE VIEW IF NOT EXISTS vw_daily_core AS
SELECT word, zipf, is_ngsl, is_nawl
FROM words_master
WHERE (is_ngsl=1 OR is_nawl=1) AND zipf IS NOT NULL;

CREATE VIEW IF NOT EXISTS vw_daily_noncore AS
SELECT word, zipf
FROM words_master
WHERE (is_ngsl=0 AND is_nawl=0) AND zipf IS NOT NULL;
