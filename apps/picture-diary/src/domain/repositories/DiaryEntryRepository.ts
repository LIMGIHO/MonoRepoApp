import { DiaryEntry } from '../entities/DiaryEntry';

export default abstract class DiaryEntryRepository {
  abstract save(entry: DiaryEntry): Promise<DiaryEntry>;

  abstract findById(id: string): Promise<DiaryEntry | null>;

  abstract listByUser(userId: string): Promise<DiaryEntry[]>;

  abstract delete(entryId: string): Promise<void>;
}
