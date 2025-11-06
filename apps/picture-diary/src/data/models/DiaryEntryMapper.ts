import { CareStat, DiaryEntry } from '../../domain/entities/DiaryEntry';
import { diaryEntryColumns, DiaryEntryRecord } from './DiaryEntryModel';

class DiaryEntryMapper {
  toRecord(entity: DiaryEntry): DiaryEntryRecord {
    const serializedStats =
      entity.careStats && entity.careStats.length > 0 ? JSON.stringify(entity.careStats) : null;

    return {
      [diaryEntryColumns.id]: entity.id,
      [diaryEntryColumns.userId]: entity.userId,
      [diaryEntryColumns.title]: entity.title,
      [diaryEntryColumns.content]: entity.content,
      [diaryEntryColumns.photoUri]: entity.photoUri,
      [diaryEntryColumns.createdAt]: entity.createdAt,
      [diaryEntryColumns.location]: entity.location,
      [diaryEntryColumns.careMetrics]: entity.careMetrics ? JSON.stringify(entity.careMetrics) : null,
      [diaryEntryColumns.careQuickNotes]:
        entity.careQuickNotes && entity.careQuickNotes.length > 0
          ? JSON.stringify(entity.careQuickNotes)
          : null,
      [diaryEntryColumns.careSummary]: entity.careSummary ?? null,
      [diaryEntryColumns.careStats]: serializedStats,
      [diaryEntryColumns.careScore]: entity.careScore,
    };
  }

  toEntity(record: DiaryEntryRecord): DiaryEntry {
    let careMetrics: Record<string, string> | null = null;
    const rawCareMetrics = record[diaryEntryColumns.careMetrics];
    if (typeof rawCareMetrics === 'string' && rawCareMetrics.length > 0) {
      try {
        const parsed = JSON.parse(rawCareMetrics);
        if (parsed && typeof parsed === 'object') {
          careMetrics = parsed as Record<string, string>;
        }
      } catch (error) {
        careMetrics = null;
      }
    }

    let careQuickNotes: string[] = [];
    const rawQuickNotes = record[diaryEntryColumns.careQuickNotes];
    if (typeof rawQuickNotes === 'string' && rawQuickNotes.length > 0) {
      try {
        const parsed = JSON.parse(rawQuickNotes);
        if (Array.isArray(parsed)) {
          careQuickNotes = parsed.filter((value) => typeof value === 'string');
        }
      } catch (error) {
        careQuickNotes = [];
      }
    }

    let careStats: CareStat[] = [];
    const rawCareStats = record[diaryEntryColumns.careStats];
    if (typeof rawCareStats === 'string' && rawCareStats.length > 0) {
      try {
        const parsed = JSON.parse(rawCareStats);
        if (Array.isArray(parsed)) {
          careStats = parsed
            .filter(
              (item) =>
                item &&
                typeof item === 'object' &&
                typeof item.id === 'string' &&
                typeof item.label === 'string' &&
                typeof item.value === 'string'
            )
            .map((item) => ({
              id: item.id,
              label: item.label,
              value: item.value,
              unit: typeof item.unit === 'string' && item.unit.length > 0 ? item.unit : null,
            }));
        }
      } catch (error) {
        careStats = [];
      }
    }

    const careScoreRaw = record[diaryEntryColumns.careScore];
    const careScore =
      typeof careScoreRaw === 'number' && Number.isFinite(careScoreRaw) ? Math.round(careScoreRaw) : null;

    return new DiaryEntry({
      id: record[diaryEntryColumns.id],
      userId: record[diaryEntryColumns.userId],
      title: record[diaryEntryColumns.title],
      content: record[diaryEntryColumns.content],
      photoUri: record[diaryEntryColumns.photoUri],
      createdAt: record[diaryEntryColumns.createdAt],
      location: record[diaryEntryColumns.location],
      careMetrics,
      careQuickNotes,
      careSummary: record[diaryEntryColumns.careSummary],
      careStats,
      careScore,
    });
  }
}

export default DiaryEntryMapper;
