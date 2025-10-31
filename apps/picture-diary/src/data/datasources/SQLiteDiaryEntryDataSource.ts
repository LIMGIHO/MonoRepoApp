import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';
import {
  createDiaryEntryTableSQL,
  diaryEntryColumns,
  diaryEntryTable,
  DiaryEntryRecord,
} from '../models/DiaryEntryModel';

class SQLiteDiaryEntryDataSource {
  private readonly db: SQLiteDatabase;

  constructor(databaseName: string = 'picture-diary.db') {
    this.db = openDatabaseSync(databaseName);
    this.initialize();
  }

  private initialize(): void {
    this.db.execSync(createDiaryEntryTableSQL);
  }

  async save(record: DiaryEntryRecord): Promise<DiaryEntryRecord> {
    await this.db.runAsync(
      `INSERT OR REPLACE INTO ${diaryEntryTable} 
      (${diaryEntryColumns.id}, ${diaryEntryColumns.userId}, ${diaryEntryColumns.title}, ${diaryEntryColumns.content}, ${diaryEntryColumns.photoUri}, ${diaryEntryColumns.createdAt}, ${diaryEntryColumns.location})
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        record[diaryEntryColumns.id],
        record[diaryEntryColumns.userId],
        record[diaryEntryColumns.title],
        record[diaryEntryColumns.content],
        record[diaryEntryColumns.photoUri],
        record[diaryEntryColumns.createdAt],
        record[diaryEntryColumns.location],
      ]
    );
    return record;
  }

  async findById(id: string): Promise<DiaryEntryRecord | null> {
    const record = await this.db.getFirstAsync<DiaryEntryRecord>(
      `SELECT * FROM ${diaryEntryTable} WHERE ${diaryEntryColumns.id} = ?`,
      [id]
    );
    return record ?? null;
  }

  async listByUser(userId: string): Promise<DiaryEntryRecord[]> {
    const records = await this.db.getAllAsync<DiaryEntryRecord>(
      `SELECT * FROM ${diaryEntryTable} WHERE ${diaryEntryColumns.userId} = ? ORDER BY ${diaryEntryColumns.createdAt} DESC`,
      [userId]
    );
    return records;
  }

  async delete(id: string): Promise<void> {
    await this.db.runAsync(`DELETE FROM ${diaryEntryTable} WHERE ${diaryEntryColumns.id} = ?`, [id]);
  }
}

export default SQLiteDiaryEntryDataSource;
