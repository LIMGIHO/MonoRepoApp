import fs from "node:fs";
import { openDb, ensureSchema } from "./db.js";
const [,, dbPath, flag] = process.argv;
const db = openDb(dbPath);
if (flag === "--init") { ensureSchema(db); console.log("schema created"); process.exit(0); }
db.exec("VACUUM; ANALYZE;");
console.log("vacuum/analyze done");
