export const diaryEntryTable = 'diary_entries';

export const diaryEntryColumns = {
  id: 'id',
  userId: 'user_id',
  title: 'title',
  content: 'content',
  photoUri: 'photo_uri',
  createdAt: 'created_at',
  location: 'location',
  careMetrics: 'care_metrics',
  careQuickNotes: 'care_quick_notes',
  careSummary: 'care_summary',
  careStats: 'care_stats',
  careScore: 'care_score',
} as const;

export const createDiaryEntryTableSQL = `
  CREATE TABLE IF NOT EXISTS ${diaryEntryTable} (
    ${diaryEntryColumns.id} TEXT PRIMARY KEY NOT NULL,
    ${diaryEntryColumns.userId} TEXT NOT NULL,
    ${diaryEntryColumns.title} TEXT,
    ${diaryEntryColumns.content} TEXT,
    ${diaryEntryColumns.photoUri} TEXT,
    ${diaryEntryColumns.createdAt} TEXT NOT NULL,
    ${diaryEntryColumns.location} TEXT,
    ${diaryEntryColumns.careMetrics} TEXT,
    ${diaryEntryColumns.careQuickNotes} TEXT,
    ${diaryEntryColumns.careSummary} TEXT,
    ${diaryEntryColumns.careStats} TEXT,
    ${diaryEntryColumns.careScore} REAL
  );
`;

export type DiaryEntryRecord = {
  [diaryEntryColumns.id]: string;
  [diaryEntryColumns.userId]: string;
  [diaryEntryColumns.title]: string | null;
  [diaryEntryColumns.content]: string | null;
  [diaryEntryColumns.photoUri]: string | null;
  [diaryEntryColumns.createdAt]: string;
  [diaryEntryColumns.location]: string | null;
  [diaryEntryColumns.careMetrics]: string | null;
  [diaryEntryColumns.careQuickNotes]: string | null;
  [diaryEntryColumns.careSummary]: string | null;
  [diaryEntryColumns.careStats]: string | null;
  [diaryEntryColumns.careScore]: number | null;
};
