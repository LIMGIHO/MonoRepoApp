import readline from "node:readline";
import { stdin as input } from "node:process";
import { openDb, ensureSchema, now } from "./db.js";
import { normWord } from "./normalize.js";

const [,, dbPath] = process.argv;
if (!dbPath) { console.error("Usage: ... | wiktextract_load <db>"); process.exit(1); }

const db = openDb(dbPath); ensureSchema(db);

// upsert 준비
const insEN = db.prepare(`
INSERT INTO dict_en (word, sense_id, pos, def, example, source, license, priority)
VALUES (@word, @sid, @pos, @def, @ex, 'wiktextract', 'CC BY-SA 3.0', 5)
ON CONFLICT(word, sense_id, source) DO UPDATE SET def=excluded.def, example=excluded.example;`);
const insKO = db.prepare(`
INSERT INTO dict_ko (word, sense_id, pos, gloss, example, source, license, priority)
VALUES (@word, @sid, @pos, @gloss, @ex, 'wiktextract', 'CC BY-SA 3.0', 5)
ON CONFLICT(word, sense_id, source) DO UPDATE SET gloss=excluded.gloss, example=excluded.example;`);

const rl = readline.createInterface({ input });
db.exec("BEGIN");
let en=0, ko=0;

for await (const line of rl) {
  if (!line.trim()) continue;
  const j = JSON.parse(line);
  const word = normWord(j["word"]); if (!word) continue;

  // 영어 정의
  if (Array.isArray(j.senses)) {
    for (const s of j.senses) {
      const pos = s.pos || j.pos || null;
      const sid = s.id || `${word}:${pos || 'x'}:${s.gloss?.slice(0,24) || 'g'}`;
      // EN 정의
      if (s.gloss && (!s.lang || s.lang === "en")) {
        insEN.run({ word, sid, pos, def: s.gloss, ex: s.examples?.[0]?.text || null });
        en++;
      }
      // KO 글로스
      if (s.gloss && s.lang === "ko") {
        insKO.run({ word, sid, pos, gloss: s.gloss, ex: s.examples?.[0]?.text || null });
        ko++;
      }
    }
  }
}
db.exec("COMMIT");
console.log(`wiktextract → dict_en:${en}, dict_ko:${ko}`);
