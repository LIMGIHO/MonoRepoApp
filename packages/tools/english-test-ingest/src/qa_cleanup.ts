import { openDb } from "./db.js";
const [,, dbPath] = process.argv;
const db = openDb(dbPath);
db.exec(`
DELETE FROM words_master
 WHERE word GLOB '*[0-9]*'
    OR length(word)=1
    OR word IN ('aa','zzz','aah','aalii'); -- 필요시 확장
`);
console.log("cleanup done");
