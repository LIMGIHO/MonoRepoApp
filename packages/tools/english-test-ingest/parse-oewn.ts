// parse-oewn.ts
// OEWN (LMF XML) -> SQLite(words_master) 스트리밍 파서 with 품질 필터
import { createReadStream, existsSync, readFileSync } from "fs";
import path from "path";
import { SaxesParser, SaxesTag } from "saxes";
import Database from "better-sqlite3";

// ---------- 설정 ----------
const STRICT = true;               // true면 하이픈 전부 불허, false면 "foo-bar" 같은 단일 하이픈만 허용
const MAX_LOG_REJECTS = 5000;      // rejected_words에 기록할 샘플 최대치
const VALID_POS = new Set(["n", "v", "a", "r", "s"]); // s -> a로 변환
const SOURCE = "oewn-2024";

// ---------- 인자 ----------
const [,, XML_PATH, DB_PATH] = process.argv;
if (!XML_PATH || !DB_PATH) {
  console.error("Usage: tsx parse-oewn.ts <oewn-xml-path> <output-db-path>");
  process.exit(1);
}
console.log("Input:", path.resolve(XML_PATH));
console.log("Output DB:", path.resolve(DB_PATH));

// ---------- allow/block ----------
const cwdDir = path.dirname(path.resolve(process.argv[1]));
function loadList(file: string): Set<string> {
  const p = path.resolve(cwdDir, file);
  if (!existsSync(p)) return new Set();
  const lines = readFileSync(p, "utf8").split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  return new Set(lines);
}
const ALLOW = loadList("allow.txt");
const BLOCK = loadList("block.txt");

// ---------- 유틸 ----------
const RE_ALPHA = /^[a-z]+$/;                // 소문자 알파벳만
const RE_ALPHA_HYPHEN = /^[a-z]+(-[a-z]+)+$/;
const RE_HAS_APOSTROPHE = /['’]/;
const RE_HAS_DIGIT = /[0-9]/;
const RE_HAS_UNDERSCORE_SPACE = /[\s_]/;
const RE_HAS_PUNCT = /[.,/#!?$%^&*;:{}=~()"[\]\\|<>]/;

function normalizePos(pos: string | undefined): "n"|"v"|"a"|"r"|null {
  if (!pos) return null;
  let p = pos.trim().toLowerCase();
  if (!VALID_POS.has(p)) return null;
  if (p === "s") p = "a"; // satellite adjective → adjective
  return p as "n"|"v"|"a"|"r";
}

function isProbablyGoodWord(w: string): { ok: boolean; reason?: string } {
  // allow/block 우선
  if (BLOCK.has(w)) return { ok: false, reason: "blocklist" };
  if (ALLOW.has(w)) return { ok: true };

  // 고유명사/약어 컷: 대문자/혼합/ALLCAPS → OEWN 공통어휘는 소문자 lemma 사용
  if (w !== w.toLowerCase()) return { ok: false, reason: "capitalized_or_mixed" };

  // 공백/언더스코어/아포스트로피/숫자/기호 컷
  if (RE_HAS_UNDERSCORE_SPACE.test(w)) return { ok: false, reason: "space_or_underscore" };
  if (RE_HAS_APOSTROPHE.test(w)) return { ok: false, reason: "apostrophe" };
  if (RE_HAS_DIGIT.test(w)) return { ok: false, reason: "digit" };
  if (RE_HAS_PUNCT.test(w)) return { ok: false, reason: "punct" };

  // 하이픈 정책
  if (w.includes("-")) {
    if (STRICT) return { ok: false, reason: "hyphen_strict" };
    // 완화 모드: 단일 하이픈, 양쪽 2+ 글자, 전체 소문자만
    if (!RE_ALPHA_HYPHEN.test(w)) return { ok: false, reason: "hyphen_bad_shape" };
  } else {
    if (!RE_ALPHA.test(w)) return { ok: false, reason: "non_alpha" };
  }

  // 길이(너무 짧거나 긴 토큰 방지): 2~30
  if (w.length < 2) return { ok: false, reason: "too_short" };
  if (w.length > 30) return { ok: false, reason: "too_long" };

  return { ok: true };
}

// ---------- DB ----------
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.exec(`
CREATE TABLE IF NOT EXISTS words_master (
  word TEXT PRIMARY KEY,
  pos  TEXT NOT NULL CHECK(pos IN ('n','v','a','r')),
  source TEXT NOT NULL,
  oewn_id TEXT
);
CREATE TABLE IF NOT EXISTS rejected_words (
  word TEXT,
  reason TEXT,
  pos TEXT,
  source TEXT,
  oewn_id TEXT
);
-- 중복 삽입 방지(단어 단위) 성능용
CREATE UNIQUE INDEX IF NOT EXISTS idx_words_master_word ON words_master(word);
CREATE INDEX IF NOT EXISTS idx_rejected_source ON rejected_words(source);
`);

const insertWord = db.prepare(
  `INSERT OR IGNORE INTO words_master (word, pos, source, oewn_id) VALUES (?, ?, ?, ?)`
);
const insertReject = db.prepare(
  `INSERT INTO rejected_words (word, reason, pos, source, oewn_id) VALUES (?, ?, ?, ?, ?)`
);

let rejectLogged = 0;
const txInsert = db.transaction((rows: Array<{word:string; pos:"n"|"v"|"a"|"r"; id?:string; reason?:string; ok:boolean}>) => {
  for (const row of rows) {
    if (row.ok) {
      insertWord.run(row.word, row.pos, SOURCE, row.id || null);
    } else if (rejectLogged < MAX_LOG_REJECTS) {
      insertReject.run(row.word, row.reason || "rejected", row.pos || null, SOURCE, row.id || null);
      rejectLogged++;
    }
  }
});

// ---------- XML 스트리밍 ----------
type CurrentEntry = {
  inLexicalEntry: boolean;
  lemma?: string;
  pos?: "n"|"v"|"a"|"r"|null;
  id?: string; // LexicalEntry/@id or Lemma/@id가 있으면 붙임(없어도 무방)
};

const current: CurrentEntry = { inLexicalEntry: false };

const parser = new SaxesParser({ xmlns: false });

// 태그 오픈
parser.on("opentag", (tag: SaxesTag) => {
  const name = tag.name;
  const at = (k: string) => (tag.attributes?.[k] as string | undefined);

  if (name === "LexicalEntry") {
    current.inLexicalEntry = true;
    current.lemma = undefined;
    current.pos = null;
    current.id = at("id") || undefined;
  }
  if (!current.inLexicalEntry) return;

  if (name === "Lemma") {
    const form = at("writtenForm") || at("writtenform") || at("form") || "";
    const posRaw = at("partOfSpeech") || at("partofspeech") || at("pos") || "";
    current.lemma = form.trim();
    current.pos = normalizePos(posRaw || undefined);
    if (!current.id) current.id = at("id") || undefined;
  }
});

// 태그 클로즈 → LexicalEntry 단위로 판정/삽입
const batch: Array<{word:string; pos:"n"|"v"|"a"|"r"; id?:string; reason?:string; ok:boolean}> = [];
const BATCH_SIZE = 500;

function flushBatch() {
  if (batch.length) {
    txInsert(batch);
    batch.length = 0;
  }
}

parser.on("closetag", (tag: SaxesTag) => {
  const name = tag.name;
  if (name !== "LexicalEntry") return;

  if (current.lemma && current.pos) {
    const w = current.lemma.trim();
    const pos = current.pos;
    const check = isProbablyGoodWord(w);
    if (check.ok) {
      batch.push({ word: w, pos, id: current.id, ok: true });
    } else {
      batch.push({ word: w, pos, id: current.id, ok: false, reason: check.reason });
    }
    if (batch.length >= BATCH_SIZE) flushBatch();
  }
  current.inLexicalEntry = false;
  current.lemma = undefined;
  current.pos = null;
  current.id = undefined;
});

parser.on("error", (e: any) => {
  console.error("XML parse error:", e.message || e);
  process.exit(1);
});

parser.on("end", () => {
  flushBatch();
  console.log("Done. Rejected logged:", rejectLogged);
});

// ---------- 실행 ----------
const rs = createReadStream(XML_PATH, { encoding: "utf8" });
rs.on("error", (e) => {
  console.error("Read error:", e.message || e);
  process.exit(1);
});
rs.on("data", (chunk) => parser.write(chunk));
rs.on("end", () => parser.close());
