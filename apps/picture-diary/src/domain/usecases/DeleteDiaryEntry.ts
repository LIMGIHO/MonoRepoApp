import DiaryEntryRepository from '../repositories/DiaryEntryRepository';

interface AnalyticsService {
  track: (eventName: string, payload?: Record<string, unknown>) => void;
}

interface CloudSyncService {
  queueEntryDeletion?: (entryId: string) => Promise<void>;
}

type Dependencies = {
  diaryEntryRepository: DiaryEntryRepository;
  analytics?: AnalyticsService | null;
  cloudSyncService?: CloudSyncService | null;
};

type DeleteDiaryEntryInput = {
  entryId: string;
};

export default class DeleteDiaryEntry {
  private readonly diaryEntryRepository: DiaryEntryRepository;
  private readonly analytics: AnalyticsService | null;
  private readonly cloudSyncService: CloudSyncService | null;

  constructor({ diaryEntryRepository, analytics = null, cloudSyncService = null }: Dependencies) {
    this.diaryEntryRepository = diaryEntryRepository;
    this.analytics = analytics ?? null;
    this.cloudSyncService = cloudSyncService ?? null;
  }

  async execute({ entryId }: DeleteDiaryEntryInput): Promise<void> {
    if (!entryId) {
      throw new Error('DeleteDiaryEntry requires an entryId');
    }

    await this.diaryEntryRepository.delete(entryId);
    this.analytics?.track('diary_entry_deleted', { entryId });
    await this.cloudSyncService?.queueEntryDeletion?.(entryId);
  }
}
