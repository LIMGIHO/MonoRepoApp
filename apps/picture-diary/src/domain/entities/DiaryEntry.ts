export interface DiaryEntryProps {
  id: string;
  userId: string;
  title?: string | null;
  content?: string | null;
  photoUri?: string | null;
  createdAt: string;
  location?: string | null;
  careMetrics?: CareMetricSelections | null;
  careQuickNotes?: CareQuickNoteId[] | null;
  careSummary?: string | null;
  careStats?: CareStat[] | null;
  careScore?: number | null;
}

export class DiaryEntry {
  readonly id: string;
  readonly userId: string;
  readonly title: string | null;
  readonly content: string | null;
  readonly photoUri: string | null;
  readonly createdAt: string;
  readonly location: string | null;
  readonly careMetrics: CareMetricSelections | null;
  readonly careQuickNotes: CareQuickNoteId[];
  readonly careSummary: string | null;
  readonly careStats: CareStat[];
  readonly careScore: number | null;

  constructor({
    id,
    userId,
    title,
    content,
    photoUri,
    createdAt,
    location,
    careMetrics = null,
    careQuickNotes = null,
    careSummary = null,
    careStats = null,
    careScore = null,
  }: DiaryEntryProps) {
    this.id = id;
    this.userId = userId;
    this.title = title ?? null;
    this.content = content ?? null;
    this.photoUri = photoUri ?? null;
    this.createdAt = createdAt;
    this.location = location ?? null;
    this.careMetrics = careMetrics ?? null;
    this.careQuickNotes = Array.isArray(careQuickNotes) ? careQuickNotes : [];
    this.careSummary = careSummary ?? null;
    this.careStats = Array.isArray(careStats) ? careStats : [];
    this.careScore = typeof careScore === 'number' ? careScore : null;
  }
}

export type CareMetricKey = 'energy' | 'appetite' | 'digestion' | 'mood';

export type CareMetricSelections = Partial<Record<CareMetricKey, string>>;

export type CareQuickNoteId =
  | 'note_medicine'
  | 'note_walk'
  | 'note_hydration'
  | 'note_cuddle'
  | string;

export type CareStat = {
  id: string;
  label: string;
  value: string;
  unit?: string | null;
};
