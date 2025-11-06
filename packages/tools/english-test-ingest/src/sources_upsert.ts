import Database from "better-sqlite3";
import { openDb, now } from "./db.js";

const dbPath = process.argv[2] || "./data/words.db";
const db = openDb(dbPath);

type Row = {
  id: string; name: string; url: string;
  license: string; license_url: string; attribution: string; notes?: string|null;
};

const rows: Row[] = [
  {
    id: "wiktextract-en",
    name: "Wiktextract (English dump)",
    url: "https://kaikki.org/dictionary/",
    license: "CC BY-SA",
    license_url: "https://creativecommons.org/licenses/by-sa/4.0/",
    attribution: "Wiktionary contributors; parsed by Wiktextract",
    notes: "Parsed JSONL dump of en Wiktionary",
  }
];

const up = db.prepare(`
INSERT INTO sources (id,name,url,license,license_url,attribution,notes)
VALUES (@id,@name,@url,@license,@license_url,@attribution,@notes)
ON CONFLICT(id) DO UPDATE SET
  name=excluded.name, url=excluded.url, license=excluded.license,
  license_url=excluded.license_url, attribution=excluded.attribution,
  notes=excluded.notes;
`);

db.transaction((list: Row[])=>{
  for (const r of list) up.run(r);
})(rows);

console.log(`Upserted ${rows.length} sources into ${dbPath}`);
