import { DiaryEntry } from '../../domain/entities/DiaryEntry';
import { diaryEntryColumns, DiaryEntryRecord } from './DiaryEntryModel';

class DiaryEntryMapper {
  toRecord(entity: DiaryEntry): DiaryEntryRecord {
    return {
      [diaryEntryColumns.id]: entity.id,
      [diaryEntryColumns.userId]: entity.userId,
      [diaryEntryColumns.title]: entity.title,
      [diaryEntryColumns.content]: entity.content,
      [diaryEntryColumns.photoUri]: entity.photoUri,
      [diaryEntryColumns.createdAt]: entity.createdAt,
      [diaryEntryColumns.location]: entity.location,
    };
  }

  toEntity(record: DiaryEntryRecord): DiaryEntry {
    return new DiaryEntry({
      id: record[diaryEntryColumns.id],
      userId: record[diaryEntryColumns.userId],
      title: record[diaryEntryColumns.title],
      content: record[diaryEntryColumns.content],
      photoUri: record[diaryEntryColumns.photoUri],
      createdAt: record[diaryEntryColumns.createdAt],
      location: record[diaryEntryColumns.location],
    });
  }
}

export default DiaryEntryMapper;
