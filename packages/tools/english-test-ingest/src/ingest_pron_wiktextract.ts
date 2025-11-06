// // tools/ingest/src/ingest_pron_wiktextract.ts
// import fs from "node:fs";
// import zlib from "node:zlib";
// import readline from "node:readline";
// import { openDb, ensureSchema, now } from "./db.js";
// import { normWord } from "./normalize.js";

// type Sound = {
//   ipa?: string;
//   audio?: string;     // 예: "En-us-breath.ogg"
//   tags?: string[];    // 예: ["US","RP"]
// };

// type Row = {
//   word?: string;
//   lang_code?: string;
//   pos?: string;
//   sounds?: Sound[];
// };

// const [, , dumpPath, dbPath, ...rest] = process.argv;
// const onlyCore = rest.includes("--only-core");

// if (!dumpPath || !dbPath) {
//   console.error("Usage: pnpm tsx src/ingest_pron_wiktextract.ts <wiktextract-en.json.gz> <words.db> [--only-core]");
//   process.exit(1);
// }

// function commonsFileUrl(filename: string) {
//   // 파일명이 주어지면 Special:FilePath로 안전하게 직접 경로화
//   // (리다이렉트/이동에도 비교적 견고)
//   return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}`;
// }

// function mapVariety(tags?: string[]): string {
//   if (!tags || !Array.isArray(tags)) return "";
//   // 태그 케이스가 섞여 있으므로 대문자로 비교
//   const T = new Set(tags.map(t => t.toUpperCase()));
//   if (T.has("US") || T.has("GA")) return "US";  // GA: General American
//   if (T.has("UK") || T.has("RP")) return "UK";  // RP: Received Pronunciation
//   if (T.has("AUSTRALIA")) return "AU";
//   if (T.has("CANADA")) return "CA";
//   return ""; // 불명/기타는 빈 문자열(== 기본키 컬럼과 일치)
// }

// const db = openDb(dbPath);
// ensureSchema(db);

// // 코어 단어 빠른 membership 체크(옵션)
// let isCore: (w: string) => boolean = () => true;
// if (onlyCore) {
//   const coreRows = db
//     .prepare(`SELECT word FROM words_master WHERE is_ngsl=1 OR is_nawl=1`)
//     .all() as { word: string }[];
//   const coreSet = new Set(coreRows.map(r => r.word));
//   isCore = (w) => coreSet.has(w);
// }

// // ⚠️ schema 전제:
// // CREATE TABLE pron (
// //   word TEXT,
// //   ipa TEXT,
// //   variety TEXT NOT NULL DEFAULT '',
// //   phonemes TEXT,
// //   stress TEXT,
// //   audio_url TEXT,
// //   source TEXT,
// //   license TEXT,
// //   priority INTEGER DEFAULT 5,
// //   PRIMARY KEY(word, ipa, source, variety)
// // );

// const upsert = db.prepare(`
//   INSERT INTO pron (
//     word, ipa, variety, phonemes, stress, audio_url, source, license, priority
//   ) VALUES (
//     @word, @ipa, @variety, @phonemes, @stress, @audio_url, @source, @license, @priority
//   )
//   ON CONFLICT(word, ipa, source, variety) DO UPDATE SET
//     -- 새 값이 있으면 덮고, 없으면 기존 유지
//     audio_url = COALESCE(excluded.audio_url, pron.audio_url),
//     license   = COALESCE(excluded.license,   pron.license),
//     -- 더 높은 우선순위가 숫자가 작다고 가정
//     priority  = MIN(pron.priority, excluded.priority),
//     -- 갱신 시간 추적이 필요하면 flags JSON 등에 따로 기록 권장
//     variety   = pron.variety
// `);

// let seen = 0, kept = 0;

// // 중복 방지(동일 word|ipa|variety|source) — 대용량 시 약간의 메모리 절약용
// const dedup = new Set<string>();
// const makeKey = (w: string, ipa: string, v: string) => `${w}||${ipa}||${v}||wiktextract`;

// const rl = readline.createInterface({
//   input: fs.createReadStream(dumpPath).pipe(zlib.createGunzip()),
//   crlfDelay: Infinity,
// });

// db.exec("BEGIN");
// for await (const line of rl) {
//   if (!line) continue;
//   let obj: Row;
//   try {
//     obj = JSON.parse(line);
//   } catch {
//     continue; // 깨진 행 무시
//   }
//   seen++;

//   if (obj.lang_code !== "en") continue;

//   const w = obj.word ? normWord(obj.word) : null;
//   if (!w || !isCore(w)) continue;

//   const sounds = Array.isArray(obj.sounds) ? obj.sounds : [];
//   for (const s of sounds) {
//     const ipa = (s.ipa ?? "").trim();
//     if (!ipa) {
//       // PK에 ipa가 포함되어 있으므로, ipa 없는 레코드는 저장 스킵
//       // (원하면 ipa 미존재 전용 보조 테이블을 따로 둘 수도 있음)
//       continue;
//     }

//     const variety = mapVariety(s.tags);          // '' | 'US' | 'UK' | 'AU' | 'CA' ...
//     const audio_url = s.audio ? commonsFileUrl(s.audio) : null;

//     const key = makeKey(w, ipa, variety);
//     if (dedup.has(key)) continue;
//     dedup.add(key);

//     upsert.run({
//       word: w,
//       ipa,
//       variety,                 // NOT NULL 제약 → 빈 문자열 허용
//       phonemes: null,          // CMUdict 등으로 추후 보강
//       stress: null,
//       audio_url,
//       source: "wiktextract",
//       license: "CC BY-SA",
//       priority: 5,
//     });
//     kept++;
//   }
// }
// db.exec("COMMIT");

// console.log(
//   `pron(wiktextract): seen=${seen}, inserted_or_updated=${kept}, onlyCore=${onlyCore}`
// );


// tools/ingest/src/ingest_pron_wiktextract.ts
import fs from "node:fs";
import zlib from "node:zlib";
import readline from "node:readline";
import { openDb, ensureSchema } from "./db.js";
import { normWord } from "./normalize.js";

type Sound = {
  ipa?: string;
  audio?: string;     // 예: "En-us-breath.ogg"
  tags?: string[];    // 예: ["US","RP","Canada"]
};

type Row = {
  word?: string;
  lang_code?: string;
  pos?: string;
  sounds?: Sound[];
};

const [, , dumpPath, dbPath, ...rest] = process.argv;
const onlyCore = rest.includes("--only-core");

if (!dumpPath || !dbPath) {
  console.error("Usage: pnpm tsx src/ingest_pron_wiktextract.ts <wiktextract-en.json.gz> <words.db> [--only-core]");
  process.exit(1);
}

function commonsFileUrl(filename: string) {
  // 파일명이 주어지면 Special:FilePath로 안전하게 직접 경로화
  return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(filename)}`;
}

function mapVariety(tags?: string[]): string {
  if (!tags || !Array.isArray(tags)) return "";
  const T = new Set(tags.map(t => t.toUpperCase()));
  if (T.has("US") || T.has("GA")) return "US";  // General American 포함
  if (T.has("UK") || T.has("RP")) return "UK";  // Received Pronunciation 포함
  if (T.has("AUSTRALIA")) return "AU";
  if (T.has("CANADA")) return "CA";
  return "";
}

/**
 * IPA 유효성 필터
 * - 양 끝 슬래시(/ /, [ ]) 제거 후 검사
 * - 접두/접미 조각(끝/시작 하이픈) 제거
 * - 최소 길이/허용문자/모음 포함 여부 체크
 */
function isValidIpa(ipaRaw: string, word: string): boolean {
  if (!ipaRaw) return false;

  // 바깥 구분자 제거: /.../ 또는 [...]
  let ipa = ipaRaw.trim();
  if ((ipa.startsWith("/") && ipa.endsWith("/")) || (ipa.startsWith("[") && ipa.endsWith("]"))) {
    ipa = ipa.slice(1, -1).trim();
  }

  // 1) 시작/끝 하이픈(형태소 조각 가능성 큼) → 제외
  if (ipa.startsWith("-") || ipa.endsWith("-")) return false;

  // 2) 최소 길이 (강세/길이표 제외하고 2자 이하면 제거)
  const ipaBare = ipa.replace(/[ˈˌ.ːˑ˘ˮ˞ˠˤːˑˈˌʼ˔˕˖˗˘˙˚˛˚ˇˉ˘˙˟ˠˡˢˣˤːˑ˞˺˻˼˽˾˿˔˕˖˗˘˙˚˛ˇˉ˘˙˟ˠˡˢˣˤːˑ˞]/g, "");
  if (ipaBare.length <= 2) return false;

  // 3) 허용문자(대략적인 IPA + 공백·점) 외 문자가 많으면 제외
  //   알파벳, IPA 상징(ɪ ʊ ə ɑ ɒ ɔ æ ɜ ɝ ɚ ʌ θ ð ŋ ʃ ʒ ɾ ɹ ɫ ʔ etc), 강세(ˈˌ), 장음(ː), 음절점(.), ʲ ʷ 등 허용
  const allowed = /^[a-zA-Zɐɑɒæɓʙβɔɕçɗɖðʤʣəɚɘɜɛɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɟʞɬɫɭʟɮɯɰŋɲɳɴɸθœøɶɔɵɹɺɻɽɾɿʀʁʂʃʄʅʆʇʈʉʊʋʌʍʎʏʐʑʒʔʕʖʗʘʼˈˌːˑ˞ˠˤ˺˳˦˥˧˨˩ˀˁ˖˗·.\s-]+$/u;
  if (!allowed.test(ipa)) return false;

  // 4) "영어 모음 음소" 가 하나 이상 포함되어야 단어 발음일 가능성↑
  //   (대략적인 세트: i ɪ e ɛ æ ə ʌ ɑ ɒ ɔ o ʊ u y ɨ ɜ ɝ ɚ ɐ ɘ ɵ œ ɒ ɜː ... )
  const vowel = /[iɪeɛæəʌɑɒɔoʊuüyɨɜɝɚɐɘɵœ]/;
  if (!vowel.test(ipa)) return false;

  // 5) 단어 길이 대비 IPA가 너무 짧으면 제거(휴리스틱)
  //    예: believe(7) vs "bi" (2) → 조각일 확률 높음
  if (ipaBare.length <= Math.max(2, Math.floor(word.length / 3))) {
    return false;
  }

  return true;
}

const db = openDb(dbPath);
ensureSchema(db);

// only-core 옵션: NGSL/NAWL만 대상
let isCore: (w: string) => boolean = () => true;
if (onlyCore) {
  const rows = db.prepare(`SELECT word FROM words_master WHERE is_ngsl=1 OR is_nawl=1`).all() as {word:string}[];
  const set = new Set(rows.map(r => r.word));
  isCore = (w) => set.has(w);
}

// ⚠️ schema 전제:
// CREATE TABLE pron (
//   word TEXT,
//   ipa TEXT,
//   variety TEXT NOT NULL DEFAULT '',
//   phonemes TEXT,
//   stress TEXT,
//   audio_url TEXT,
//   source TEXT,
//   license TEXT,
//   priority INTEGER DEFAULT 5,
//   PRIMARY KEY(word, ipa, source, variety)
// );

const upsert = db.prepare(`
  INSERT INTO pron (
    word, ipa, variety, phonemes, stress, audio_url, source, license, priority
  ) VALUES (
    @word, @ipa, @variety, @phonemes, @stress, @audio_url, @source, @license, @priority
  )
  ON CONFLICT(word, ipa, source, variety) DO UPDATE SET
    audio_url = COALESCE(excluded.audio_url, pron.audio_url),
    license   = COALESCE(excluded.license,   pron.license),
    priority  = MIN(pron.priority, excluded.priority)
`);

let seen = 0, kept = 0;
const dedup = new Set<string>();
const makeKey = (w: string, ipa: string, v: string) => `${w}||${ipa}||${v}||wiktextract`;

const rl = readline.createInterface({
  input: fs.createReadStream(dumpPath).pipe(zlib.createGunzip()),
  crlfDelay: Infinity,
});

db.exec("BEGIN");
for await (const line of rl) {
  if (!line) continue;
  let obj: Row;
  try { obj = JSON.parse(line); } catch { continue; }
  seen++;

  if (obj.lang_code !== "en") continue;

  const w = obj.word ? normWord(obj.word) : null;
  if (!w || !isCore(w)) continue;

  const sounds = Array.isArray(obj.sounds) ? obj.sounds : [];
  for (const s of sounds) {
    const ipaRaw = (s.ipa ?? "").trim();
    if (!isValidIpa(ipaRaw, w)) continue;

    // variety / audio
    const variety = mapVariety(s.tags);
    const audio_url = s.audio ? commonsFileUrl(s.audio) : null;

    const key = makeKey(w, ipaRaw, variety);
    if (dedup.has(key)) continue;
    dedup.add(key);

    upsert.run({
      word: w,
      ipa: ipaRaw,
      variety,
      phonemes: null, // 추후 CMUdict로 보강
      stress: null,
      audio_url,
      source: "wiktextract",
      license: "CC BY-SA",
      priority: 5,
    });
    kept++;
  }
}
db.exec("COMMIT");

console.log(`pron(wiktextract): seen=${seen}, inserted_or_updated=${kept}, onlyCore=${onlyCore}`);
