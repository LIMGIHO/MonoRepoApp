// // tools/ingest/src/ngsl_nawl_merge.ts
// console.log("[args]", process.argv.slice(2));

// import fs from "node:fs";
// import path from "node:path";
// import { parse } from "csv-parse/sync";
// import { openDb, ensureSchema, now } from "./db.js";
// import { normWord } from "./normalize.js";

// // CSV 컬럼 후보 타입
// type Row = {
//   word?: string; Word?: string; headword?: string;
//   pos?: string; PoS?: string;
// };

// // CLI 파싱
// const argv = process.argv.slice(2);
// let ngslPath = "";
// let nawlPath = "";
// let dbPath = "";
// for (let i = 0; i < argv.length; i++) {
//   const a = argv[i];
//   if (a === "--ngsl") ngslPath = argv[++i];
//   else if (a === "--nawl") nawlPath = argv[++i];
//   else if (a === "--db") dbPath = argv[++i];
// }

// if (!dbPath || (!ngslPath && !nawlPath)) {
//   console.error("Usage: ngsl_nawl_merge --ngsl <ngsl.csv> --nawl <nawl.csv> --db <words.db>");
//   process.exit(1);
// }

// // 절대경로 고정
// const absDb   = path.resolve(dbPath);
// const absNgsl = ngslPath ? path.resolve(ngslPath) : "";
// const absNawl = nawlPath ? path.resolve(nawlPath) : "";

// const db = openDb(absDb);
// ensureSchema(db);

// // 업서트(공통) — 이미 있으면 플래그만 올림, 없으면 새로 삽입(Zipf는 NULL로 둘 수 있음)
// const upsertBase = db.prepare(`
// INSERT INTO words_master (word, lemma, pos, zipf, source_tags, is_lemma, created_at, updated_at)
// VALUES (@word, @lemma, @pos, NULL, @tag, 1, @ts, @ts)
// ON CONFLICT(word) DO UPDATE SET
//   source_tags = CASE
//     WHEN instr(COALESCE(words_master.source_tags,''), @tag) > 0
//     THEN words_master.source_tags
//     ELSE trim(words_master.source_tags || ',' || @tag, ',')
//   END,
//   updated_at = excluded.updated_at
// `);

// // 플래그 올리기 (is_ngsl / is_nawl)
// const setNgsl = db.prepare(`
//   UPDATE words_master
//      SET is_ngsl = 1,
//          updated_at = @ts
//    WHERE word = @word
// `);
// const setNawl = db.prepare(`
//   UPDATE words_master
//      SET is_nawl = 1,
//          updated_at = @ts
//    WHERE word = @word
// `);

// function loadCsv(p: string): Row[] {
//   const raw = fs.readFileSync(p);
//   return parse<Row>(raw, { columns: true, skip_empty_lines: true });
// }

// function* iterWords(rows: Row) { /* dummy to hint type */ }

// function mergeFile(tag: "ngsl" | "nawl", csvPath: string) {
//   const recs = loadCsv(csvPath);
//   let seen = 0, insertedOrTouched = 0, flagged = 0;

//   db.exec("BEGIN");
//   for (const r of recs) {
//     seen++;
//     const raw = r.word ?? r.Word ?? r.headword;
//     const w = raw ? normWord(raw) : null;
//     if (!w) continue;

//     const posRaw = r.pos ?? r.PoS ?? "";
//     const pos = posRaw ? posRaw.toLowerCase() : null;

//     upsertBase.run({ word: w, lemma: w, pos, tag, ts: now() });
//     insertedOrTouched++;

//     if (tag === "ngsl") { setNgsl.run({ word: w, ts: now() }); }
//     else { setNawl.run({ word: w, ts: now() }); }
//     flagged++;
//   }
//   db.exec("COMMIT");
//   console.log(`[${tag}] rows: ${seen}, upserted: ${insertedOrTouched}, flagged: ${flagged}`);
// }

// // 실행
// if (absNgsl) mergeFile("ngsl", absNgsl);
// if (absNawl) mergeFile("nawl", absNawl);

// console.log("NGSL/NAWL merge done.");



// tools/ingest/src/ngsl_nawl_merge.ts
console.log("[args]", process.argv.slice(2));

import fs from "node:fs";
import path from "node:path";
import { parse } from "csv-parse/sync";
import { openDb, ensureSchema, now } from "./db.js";
import { normWord } from "./normalize.js";

type Row = Record<string, string | undefined>;

type SrcCfg = {
  path: string;
  tag: "ngsl" | "nawl";
  hasHeader: boolean;       // 헤더 유무
  colIndex: number;         // 헤더 없을 때: 단어 컬럼(0-based)
  headerKeys: string[];     // 헤더 있을 때: 단어로 인정할 키 후보
  posKeys: string[];        // 헤더 있을 때: 품사 키 후보(옵션)
};

function parseArgv(argv: string[]) {
  // 기본값: 헤더 있음(true), 단어 컬럼 0번(헤더 없을 때)
  const cfg: { ngsl?: SrcCfg; nawl?: SrcCfg; db?: string } = {};
  let i = 0;
  function readCfg(tag: "ngsl"|"nawl", p: string) {
    return {
      path: path.resolve(p),
      tag,
      hasHeader: true,
      colIndex: 0,
      headerKeys: ["word","Word","headword","lemma","Lemma"],
      posKeys: ["pos","PoS","part_of_speech"]
    } as SrcCfg;
  }

  while (i < argv.length) {
    const a = argv[i++];
    if (a === "--db") {
      cfg.db = path.resolve(argv[i++]!);
    } else if (a === "--ngsl") {
      cfg.ngsl = readCfg("ngsl", argv[i++]!);
    } else if (a === "--nawl") {
      cfg.nawl = readCfg("nawl", argv[i++]!);
    } else if (a === "--ngsl-no-header" && cfg.ngsl) {
      cfg.ngsl.hasHeader = false;
    } else if (a === "--nawl-no-header" && cfg.nawl) {
      cfg.nawl.hasHeader = false;
    } else if (a === "--ngsl-col" && cfg.ngsl) {
      cfg.ngsl.colIndex = parseInt(argv[i++]!, 10);
    } else if (a === "--nawl-col" && cfg.nawl) {
      cfg.nawl.colIndex = parseInt(argv[i++]!, 10);
    } else if (a === "--ngsl-word-keys" && cfg.ngsl) {
      cfg.ngsl.headerKeys = argv[i++]!.split(",");
    } else if (a === "--nawl-word-keys" && cfg.nawl) {
      cfg.nawl.headerKeys = argv[i++]!.split(",");
    }
  }
  if (!cfg.db || (!cfg.ngsl && !cfg.nawl)) {
    console.error(`Usage:
  pnpm tsx src/ngsl_nawl_merge.ts \\
    --db   ./data/words.db \\
    [--ngsl ./data/ngsl.csv [--ngsl-no-header|--ngsl-col 0|--ngsl-word-keys word,lemma]] \\
    [--nawl ./data/nawl.csv [--nawl-no-header|--nawl-col 0|--nawl-word-keys word,lemma]]`);
    process.exit(1);
  }
  return cfg as { db: string; ngsl?: SrcCfg; nawl?: SrcCfg };
}

const args = parseArgv(process.argv.slice(2));

const db = openDb(args.db);
ensureSchema(db);

// upsert + 플래그
const upsertBase = db.prepare(`
INSERT INTO words_master (word, lemma, pos, zipf, source_tags, is_lemma, created_at, updated_at)
VALUES (@word, @lemma, @pos, NULL, @tag, 1, @ts, @ts)
ON CONFLICT(word) DO UPDATE SET
  source_tags = CASE
    WHEN instr(COALESCE(words_master.source_tags,''), @tag) > 0
    THEN words_master.source_tags
    ELSE trim(words_master.source_tags || ',' || @tag, ',')
  END,
  updated_at = excluded.updated_at
`);
const setNgsl = db.prepare(`UPDATE words_master SET is_ngsl=1, updated_at=@ts WHERE word=@word`);
const setNawl = db.prepare(`UPDATE words_master SET is_nawl=1, updated_at=@ts WHERE word=@word`);

function loadCsvRows(p: string, hasHeader: boolean, colIndex: number = 0): Row[] {
  const raw = fs.readFileSync(p);
  if (hasHeader) {
    return parse(raw, { columns: true, skip_empty_lines: true }) as Row[];
  } else {
    const data = parse(raw, { columns: false, skip_empty_lines: true }) as unknown as string[][];
    return data.map(row => ({ [String(colIndex)]: row[colIndex] }));
  }
}

function extractWord(row: Row, cfg: SrcCfg, idx: number): { word: string|null, pos: string|null } {
  if (cfg.hasHeader) {
    for (const k of cfg.headerKeys) {
      const v = row[k];
      if (v) {
        const w = normWord(v);
        const pos = (cfg.posKeys.map(pk => row[pk]).find(Boolean) || "")?.toLowerCase() || null;
        return { word: w, pos };
      }
    }
    return { word: null, pos: null };
  } else {
    // 헤더 없음 → 배열처럼 들어오므로 첫 컬럼(또는 지정 colIndex)
    const arr = row as unknown as string[]; // csv-parse는 columns:false면 배열 반환
    const raw = arr?.[cfg.colIndex];
    const w = raw ? normWord(raw) : null;
    return { word: w, pos: null };
  }
}

function tryAutoFallback(p: string, cfg: SrcCfg) {
  // 헤더라고 가정했는데 단어 하나도 못 찾으면 → 헤더 없음 + colIndex=0로 재파싱
  const rowsHeader = loadCsvRows(p, true);
  let hit = 0;
  for (let i = 0; i < Math.min(rowsHeader.length, 50); i++) {
    const { word } = extractWord(rowsHeader[i], cfg, i);
    if (word) { hit++; }
  }
  if (hit === 0) {
    console.warn(`[auto] No header-like keys found in ${p}. Falling back to no-header, col=0`);
    cfg.hasHeader = false;
    cfg.colIndex = 0;
  }
}

function mergeOne(cfg: SrcCfg) {
  // 자동 폴백 체크
  tryAutoFallback(cfg.path, cfg);

  const rows = loadCsvRows(cfg.path, cfg.hasHeader, cfg.colIndex);
  let seen = 0, touched = 0, flagged = 0;

  db.exec("BEGIN");
  for (let i = 0; i < rows.length; i++) {
    seen++;
    const { word, pos } = extractWord(rows[i], cfg, i);
    if (!word) continue;

    upsertBase.run({ word, lemma: word, pos, tag: cfg.tag, ts: now() }); touched++;
    if (cfg.tag === "ngsl") { setNgsl.run({ word, ts: now() }); } else { setNawl.run({ word, ts: now() }); }
    flagged++;
  }
  db.exec("COMMIT");
  console.log(`[${cfg.tag}] rows:${seen}, upserted_or_touched:${touched}, flagged:${flagged}, header:${cfg.hasHeader}, colIndex:${cfg.colIndex}`);
}

// 실행
if (args.ngsl) mergeOne(args.ngsl);
if (args.nawl) mergeOne(args.nawl);

console.log("NGSL/NAWL merge done.");
