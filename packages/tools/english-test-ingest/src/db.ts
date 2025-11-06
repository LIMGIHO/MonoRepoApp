// tools/ingest/src/db.ts
import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";

export function now() {
  return Math.floor(Date.now() / 1000);
}

export function openDb(dbPath: string) {
  const abs = path.resolve(dbPath);
  console.log("[openDb] path:", abs);

  // 헤더로 진짜 SQLite 파일인지 확인
  const head = fs.readFileSync(abs, { flag: "r" }).subarray(0, 16).toString();
  if (!head.startsWith("SQLite format 3")) {
    throw new Error(`Not a SQLite file: ${abs}`);
  }

  const db = new Database(abs);           // 1) 연결
  db.prepare("PRAGMA schema_version").pluck().get(); // 2) 가벼운 체크

  // 3) 필요한 PRAGMA 적용(실패해도 치명적 아님)
  try {
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
  } catch (e) {
    console.warn("[openDb] PRAGMA skipped:", (e as Error).message);
  }
  return db;
}

export function ensureSchema(db: Database.Database) {
  // words_master 기본 스키마(이미 있다면 NO-OP)
  db.exec(`
    CREATE TABLE IF NOT EXISTS words_master (
      word TEXT PRIMARY KEY,
      lemma TEXT,
      pos TEXT,
      zipf REAL,
      source_tags TEXT,
      is_lemma INTEGER DEFAULT 1,
      flags JSON,
      created_at INTEGER,
      updated_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS dict_en (
      word TEXT, sense_id TEXT, pos TEXT, def TEXT, example TEXT,
      source TEXT, license TEXT, priority INTEGER DEFAULT 5,
      PRIMARY KEY(word, sense_id, source)
    );
    CREATE TABLE IF NOT EXISTS dict_ko (
      word TEXT, sense_id TEXT, pos TEXT, gloss TEXT, example TEXT,
      source TEXT, license TEXT, priority INTEGER DEFAULT 5,
      PRIMARY KEY(word, sense_id, source)
    );
    CREATE TABLE IF NOT EXISTS sources (
      id TEXT PRIMARY KEY, name TEXT, url TEXT,
      license TEXT, license_url TEXT, attribution TEXT, notes TEXT
    );
  `);

  // is_ngsl / is_nawl 컬럼이 없으면 추가 (안전하게)
  ensureColumn(db, "words_master", "is_ngsl", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "words_master", "is_nawl", "INTEGER NOT NULL DEFAULT 0");

  // 인덱스 (있으면 NO-OP)
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_words_zipf  ON words_master(zipf DESC);
    CREATE INDEX IF NOT EXISTS idx_words_ngsl ON words_master(is_ngsl, zipf DESC);
    CREATE INDEX IF NOT EXISTS idx_words_nawl ON words_master(is_nawl, zipf DESC);
  `);
}

function ensureColumn(db: Database.Database, table: string, col: string, ddl: string) {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  const has = rows.some(r => r.name === col);
  if (!has) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl};`);
  }
}
