import {
  CareMetricSelections,
  CareQuickNoteId,
  CareStat,
  DiaryEntry,
} from '../entities/DiaryEntry';
import DiaryEntryRepository from '../repositories/DiaryEntryRepository';

type Dependencies = {
  diaryEntryRepository: DiaryEntryRepository;
};

type UpdateDiaryEntryChanges = {
  title?: string | null;
  content?: string | null;
  photoUri?: string | null;
  location?: string | null;
  careMetrics?: CareMetricSelections | null;
  careQuickNotes?: CareQuickNoteId[] | null;
  careSummary?: string | null;
  careStats?: CareStat[] | null;
  careScore?: number | null;
};

type UpdateDiaryEntryInput = {
  entryId: string;
  userId: string;
  changes: UpdateDiaryEntryChanges;
};

export default class UpdateDiaryEntry {
  private readonly diaryEntryRepository: DiaryEntryRepository;

  constructor({ diaryEntryRepository }: Dependencies) {
    this.diaryEntryRepository = diaryEntryRepository;
  }

  async execute({ entryId, userId, changes }: UpdateDiaryEntryInput): Promise<DiaryEntry> {
    const existing = await this.diaryEntryRepository.findById(entryId);

    if (!existing) {
      throw new Error('일기를 찾을 수 없습니다.');
    }

    if (existing.userId !== userId) {
      throw new Error('해당 일기를 수정할 권한이 없습니다.');
    }

    const updated = new DiaryEntry({
      id: existing.id,
      userId: existing.userId,
      title: changes.title !== undefined ? changes.title : existing.title,
      content: changes.content !== undefined ? changes.content : existing.content,
      photoUri: changes.photoUri !== undefined ? changes.photoUri : existing.photoUri,
      createdAt: existing.createdAt,
      location: changes.location !== undefined ? changes.location : existing.location,
      careMetrics: changes.careMetrics !== undefined ? changes.careMetrics : existing.careMetrics,
      careQuickNotes:
        changes.careQuickNotes !== undefined ? changes.careQuickNotes : existing.careQuickNotes,
      careSummary: changes.careSummary !== undefined ? changes.careSummary : existing.careSummary,
      careStats: changes.careStats !== undefined ? changes.careStats : existing.careStats,
      careScore: changes.careScore !== undefined ? changes.careScore : existing.careScore,
    });

    await this.diaryEntryRepository.save(updated);

    return updated;
  }
}
