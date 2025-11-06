// src/components/db/db.ts
import { WordData } from '@application/api/types';
import { SQLiteBindValue } from 'expo-sqlite';
import { getDb } from '@infrastructure/db/db.bootstrap';

async function probeOpenedDb() {
  const db = getDb();
  const dblist = await db.getAllAsync('PRAGMA database_list;') as any[];
  console.log('[PROBE] opened database_list=', dblist);
  // 예: [{seq:0, name:'main', file:'/data/user/0/.../files/SQLite/words.db'}]

  const cnt = await db.getFirstAsync('SELECT COUNT(*) c FROM daily_words;') as { c: number } | null;
  const last5 = await db.getAllAsync(
    'SELECT date, word FROM daily_words ORDER BY date DESC LIMIT 5;'
  ) as Array<{date:string; word:string}>;
  console.log('[PROBE] opened COUNT=', cnt, 'last5=', last5);
}


export async function getWordByDate(date: string): Promise<WordData | null> {
  const db = getDb();
  const row = await db.getFirstAsync(
    `SELECT date,word,pos,glossShort,url,source,updatedAt FROM daily_words WHERE date = ?`,
    [date as SQLiteBindValue]
  ) as WordData | null;

  await probeOpenedDb();
  const temp = await db.getFirstAsync(
    `SELECT date,word,pos,glossShort,url,source,updatedAt FROM daily_words`,
    [date as SQLiteBindValue]
  ) as WordData | null;
  console.log('[DB] temp =', temp);

  return row ?? null;
}

export async function upsertWord(w: WordData): Promise<void> {
  const db = getDb();
  const now = Date.now();
  await db.runAsync(
    `
    INSERT INTO daily_words (date, word, pos, glossShort, url, source, updatedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(date) DO UPDATE SET
      word=excluded.word,
      pos=excluded.pos,
      glossShort=excluded.glossShort,
      url=excluded.url,
      source=excluded.source,
      updatedAt=excluded.updatedAt
    `,
    [
      w.date,
      w.word,
      w.pos ?? null,
      w.glossShort ?? null,
      w.url ?? null,
      w.source ?? null,
      now,
    ] as SQLiteBindValue[]
  );
}
