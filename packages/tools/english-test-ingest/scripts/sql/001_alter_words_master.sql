-- sql/001_alter_words_master.sql
-- 기존 DB에 NGSL/NAWL 플래그 컬럼과 인덱스를 추가하는 마이그레이션
-- 중복 실행 시 "duplicate column name" 에러가 날 수 있으므로
-- sqlite3 CLI에서 .bail off 로 오류 무시 설정 후 실행을 권장합니다.

BEGIN;

-- 컬럼 추가 (이미 있으면 에러 → .bail off 로 무시)
ALTER TABLE words_master ADD COLUMN is_ngsl INTEGER NOT NULL DEFAULT 0;
ALTER TABLE words_master ADD COLUMN is_nawl INTEGER NOT NULL DEFAULT 0;

-- 인덱스는 IF NOT EXISTS 지원
CREATE INDEX IF NOT EXISTS idx_words_zipf  ON words_master(zipf DESC);
CREATE INDEX IF NOT EXISTS idx_words_ngsl  ON words_master(is_ngsl, zipf DESC);
CREATE INDEX IF NOT EXISTS idx_words_nawl  ON words_master(is_nawl, zipf DESC);

COMMIT;


-- # 오류 무시 모드로 마이그레이션 읽기
-- sqlite3 ./data/words.db ".bail off" ".read ./scripts/sql/001_alter_words_master.sql"
