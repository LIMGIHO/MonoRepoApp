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
