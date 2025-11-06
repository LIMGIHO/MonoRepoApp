// tools/ingest/src/wordfreq_to_master.ts

/**
 * 사용법:
 * pnpm tsx tools/ingest/src/wordfreq_to_master.ts \
 *   ./tools/ingest/data/wordfreq_top120k.txt \
 *   ./tools/ingest/data/words.db \
 *   --min-zipf 2.7 --limit 40000
 *
 * 난이도/수량 조절:
 *  - 너무 많다: --min-zipf 값을 높이거나, --limit로 컷
 *  - 너무 적다: --min-zipf 값을 낮추거나, export 단계에서 --n↑/--min-zipf↓
 */

import fs from 'fs';
import path from 'path';
import readline from 'readline';
import Database from 'better-sqlite3';

type Row = { word: string; zipf: number };

function parseArgs() {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: tsx wordfreq_to_master.ts <input.txt> <out.db> [--min-zipf 0] [--limit N]');
    process.exit(1);
  }
  const input = path.resolve(args[0]);
  const outdb = path.resolve(args[1]);

  let minZipf = 0;
  let limit = Number.MAX_SAFE_INTEGER;
  for (let i = 2; i < args.length; i++) {
    if (args[i] === '--min-zipf') minZipf = parseFloat(args[++i]);
    else if (args[i] === '--limit') limit = parseInt(args[++i], 10);
  }
  return { input, outdb, minZipf, limit };
}

function ensureSchema(db: Database.Database) {
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA synchronous=NORMAL;

    CREATE TABLE IF NOT EXISTS words_master (
      word        TEXT PRIMARY KEY,
      lemma       TEXT,
      pos         TEXT,
      zipf        REAL,
      source_tags TEXT,
      is_lemma    INTEGER DEFAULT 1,
      flags       JSON,
      is_ngsl     INTEGER NOT NULL DEFAULT 0,
      is_nawl     INTEGER NOT NULL DEFAULT 0,
      is_stop     INTEGER NOT NULL DEFAULT 0,
      created_at  INTEGER,
      updated_at  INTEGER
    );
  `);
}

function openDb(outdb: string) {
  fs.mkdirSync(path.dirname(outdb), { recursive: true });
  const db = new Database(outdb);
  ensureSchema(db);
  return db;
}

async function readTsv(input: string): Promise<Row[]> {
  const rl = readline.createInterface({
    input: fs.createReadStream(input, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  const rows: Row[] = [];
  for await (const line of rl) {
    const s = line.trim();
    if (!s) continue;
    const [w, z] = s.split(/\t/);
    if (!w || !z) continue;
    const zipf = Number(z);
    if (Number.isNaN(zipf)) continue;
    rows.push({ word: w, zipf });
  }
  return rows;
}

async function main() {
  const { input, outdb, minZipf, limit } = parseArgs();
  if (!fs.existsSync(input)) {
    console.error(`Input not found: ${input}`);
    process.exit(1);
  }

  const rows = await readTsv(input);
  // 1차: zipf 필터
  let filtered = rows.filter(r => r.zipf >= minZipf);
  // 2차: 상위 컷
  if (filtered.length > limit) filtered = filtered.slice(0, limit);

  const now = Math.floor(Date.now() / 1000);
  const db = openDb(outdb);

  const up = db.prepare(`
    INSERT INTO words_master (word, lemma, pos, zipf, source_tags, is_lemma, flags, created_at, updated_at)
    VALUES (@word, @lemma, @pos, @zipf, @source_tags, 1, NULL, @ts, @ts)
    ON CONFLICT(word) DO UPDATE SET
      zipf=excluded.zipf,
      source_tags=(
        CASE
          WHEN words_master.source_tags IS NULL OR words_master.source_tags = '' THEN 'wordfreq'
          WHEN words_master.source_tags LIKE '%wordfreq%' THEN words_master.source_tags
          ELSE words_master.source_tags || ',wordfreq'
        END
      ),
      updated_at=excluded.updated_at
  `);

  const tx = db.transaction((items: Row[]) => {
    for (const it of items) {
      up.run({
        word: it.word,
        lemma: it.word,      // 초기엔 lemma=word (후속 단계에서 보정)
        pos: null,
        zipf: it.zipf,
        source_tags: 'wordfreq',
        ts: now,
      });
    }
  });

  tx(filtered);

  console.log(`Upserted ${filtered.length} words into ${outdb} (min_zipf=${minZipf}, limit=${limit === Number.MAX_SAFE_INTEGER ? '∞' : limit})`);
  db.close();
}

main().catch(e => {
  console.error(e);
  process.exit(1);
});
