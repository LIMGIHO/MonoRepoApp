// wiktextract JSONL(.gz) → dict_en / dict_ko 인제스트
// 사용 예:
// pnpm tsx src/ingest_wiktextract.ts ./data/wiktextract-en.json.gz ./data/words.db \
//   --only-core --max-senses=2 --max-def-chars=160 --sample-lines=0

import fs from "node:fs";
import zlib from "node:zlib";
import readline from "node:readline";
import { openDb, ensureSchema, now } from "./db.js";

// -----------------------------
// 인자 파싱 (필수2 + 옵션들)
// -----------------------------
const args = new Map<string, string | true>();
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (a.startsWith("--")) {
    const [k, v] = a.split("=");
    args.set(k, v ?? true);
  } else if (!args.has("<dump>")) {
    args.set("<dump>", a);
  } else if (!args.has("<db>")) {
    args.set("<db>", a);
  }
}
const dumpPath = args.get("<dump>") as string;
const dbPath   = args.get("<db>") as string;

if (!dumpPath || !dbPath) {
  console.error("Usage: ingest_wiktextract <wiktextract-en.json(.gz)> <db> [--only-core] [--max-senses=2] [--max-def-chars=160] [--sample-lines=N]");
  process.exit(1);
}

const ONLY_CORE      = args.has("--only-core");                         // NGSL/NAWL만 대상
const MAX_SENSES     = Number(args.get("--max-senses") ?? 2);           // 단어당 최대 정의 수
const MAX_DEF_CHARS  = Number(args.get("--max-def-chars") ?? 160);      // 정의 길이 컷
const SAMPLE_LINES   = Number(args.get("--sample-lines") ?? 0);         // 테스트용: N줄까지만

// -----------------------------
// DB 준비
// -----------------------------
const db = openDb(dbPath);
ensureSchema(db);

// 대상 단어 셋 구성
let allowWords = new Set<string>();
{
  let sql = "SELECT word FROM words_master";
  if (ONLY_CORE) sql += " WHERE is_ngsl=1 OR is_nawl=1";
  const rows = db.prepare(sql).all() as { word: string }[];
  allowWords = new Set(rows.map(r => r.word));
}

// sources 테이블 등록(없으면)
const upsertSource = db.prepare(`
INSERT INTO sources(id, name, url, license, license_url, attribution, notes)
VALUES (@id, @name, @url, @license, @license_url, @attribution, @notes)
ON CONFLICT(id) DO UPDATE SET
  name=excluded.name, url=excluded.url, license=excluded.license,
  license_url=excluded.license_url, attribution=excluded.attribution,
  notes=excluded.notes;
`);
upsertSource.run({
  id: "wiktextract-en",
  name: "Wiktextract (English dump)",
  url: "https://kaikki.org/dictionary/",
  license: "CC BY-SA",
  license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
  attribution: "Wiktionary contributors; parsed by Wiktextract",
  notes: "Parsed JSONL dump of en Wiktionary"
});

// dict_en / dict_ko 업서트
const insEn = db.prepare(`
INSERT INTO dict_en(word, sense_id, pos, def, example, source, license, priority)
VALUES (@word, @sid, @pos, @def, @ex, 'wiktextract-en', 'CC BY-SA', 5)
ON CONFLICT(word, sense_id, source) DO UPDATE SET
  def=excluded.def, example=excluded.example;
`);
const insKo = db.prepare(`
INSERT INTO dict_ko(word, sense_id, pos, gloss, example, source, license, priority)
VALUES (@word, @sid, @pos, @gloss, @ex, 'wiktextract-en', 'CC BY-SA', 6)
ON CONFLICT(word, sense_id, source) DO UPDATE SET
  gloss=excluded.gloss, example=excluded.example;
`);

// -----------------------------
// 헬퍼: 위키텍스트렉트 한 줄 파싱 타입(느슨하게)
// -----------------------------
type WtSense = {
  gloss?: string;
  glosses?: string[];
  definition?: string;
  raw_glosses?: string[];
  examples?: { text?: string }[];
  // 일부 덤프는 "id" 또는 "senseid" 필드가 있음
  id?: string | number;
  senseid?: string | number;
  // 품사
  pos?: string;
};

type WtTranslation = {
  lang?: string;       // "Korean"
  lang_code?: string;  // "ko"
  word?: string;       // 번역 표기
  sense?: string;      // 대응 sense 텍스트
};

type WtLine = {
  word?: string;
  lang?: string;        // "English"
  lang_code?: string;   // "en"
  pos?: string;
  senses?: WtSense[];
  translations?: WtTranslation[];
};

// -----------------------------
// 헬퍼: 정의 텍스트 추출(가장 짧고 깔끔한 한 줄)
// -----------------------------
function extractDef(s: WtSense): string | null {
  const pick = (arr?: string[]) =>
    (arr && arr.find(v => v && v.trim().length > 0)) || null;

  let d =
    s.gloss?.trim() ||
    pick(s.glosses?.map(x => x?.trim())) ||
    s.definition?.trim() ||
    pick(s.raw_glosses?.map(x => x?.trim())) ||
    null;

  if (!d) return null;
  if (d.length > MAX_DEF_CHARS) d = d.slice(0, MAX_DEF_CHARS).trim();
  return d;
}

function extractExample(s: WtSense): string | null {
  const ex = s.examples?.find(e => !!e.text?.trim())?.text?.trim();
  return ex ? (ex.length > 200 ? ex.slice(0, 200).trim() : ex) : null;
}

function normPos(p?: string): string | null {
  if (!p) return null;
  const t = p.toLowerCase();
  // 위키 품사를 간단 매핑(최소한)
  if (t.startsWith("noun")) return "noun";
  if (t.startsWith("verb")) return "verb";
  if (t.startsWith("adj"))  return "adjective";
  if (t.startsWith("adv"))  return "adverb";
  return t;
}

// -----------------------------
// 스트리밍 읽기(압축 자동 감지)
// -----------------------------
function createLineReader(path: string) {
  const rs = fs.createReadStream(path);
  if (path.endsWith(".gz")) {
    const gunzip = zlib.createGunzip();
    rs.on("error", e => gunzip.emit("error", e));
    return readline.createInterface({ input: rs.pipe(gunzip) });
  }
  return readline.createInterface({ input: rs });
}

// -----------------------------
// 메인 루프
// -----------------------------
(async () => {
  const rl = createLineReader(dumpPath);

  let seen = 0;
  let keptEn = 0;
  let keptKo = 0;
  let skippedLang = 0;
  let skippedWord = 0;

  db.exec("BEGIN");
  for await (const line of rl) {
    if (!line) continue;
    seen++;
    if (SAMPLE_LINES > 0 && seen > SAMPLE_LINES) break;

    let obj: WtLine;
    try {
      obj = JSON.parse(line);
    } catch {
      continue;
    }

    // 영어만
    if ((obj.lang_code || obj.lang) !== "en" && obj.lang !== "English") {
      skippedLang++;
      continue;
    }

    const w = obj.word?.toLowerCase();
    if (!w || !allowWords.has(w)) {
      skippedWord++;
      continue;
    }

    const pos = normPos(obj.pos || undefined);

    // ---------- 영어 정의 ----------
    if (obj.senses && obj.senses.length > 0) {
      let count = 0;
      for (const s of obj.senses) {
        if (count >= MAX_SENSES) break;
        const def = extractDef(s);
        if (!def) continue;
        const ex = extractExample(s);

        const sidRaw = s.id ?? s.senseid ?? count;
        const sid = String(sidRaw);

        insEn.run({
          word: w,
          sid,
          pos,
          def,
          ex: ex ?? null
        });

        keptEn++;
        count++;
      }
    }

    // ---------- 한국어 번역 ----------
    if (obj.translations && obj.translations.length > 0) {
      // 영어-한국어 매핑만 저장
      const kos = obj.translations.filter(t =>
        (t.lang_code === "ko") || (t.lang === "Korean")
      );
      let idx = 0;
      for (const t of kos) {
        if (!t.word) continue;
        const gloss = t.word.trim();
        if (!gloss) continue;

        const sid = `ko:${idx}`;
        insKo.run({
          word: w,
          sid,
          pos,
          gloss,
          ex: null
        });
        keptKo++;
        idx++;
      }
    }
  }
  db.exec("COMMIT");

  console.log(`wiktextract: seen=${seen}, en_defs=${keptEn}, ko_translations=${keptKo}, skipped_lang=${skippedLang}, skipped_word=${skippedWord}`);
})();
