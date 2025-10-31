import { DiaryEntry } from '../entities/DiaryEntry';
import DiaryEntryRepository from '../repositories/DiaryEntryRepository';

interface IdProvider {
  generate: () => string;
}

interface Clock {
  now: () => string;
}

interface CloudSyncService {
  queueEntrySync: (entry: DiaryEntry) => Promise<void>;
  queueEntryDeletion?: (entryId: string) => Promise<void>;
}

interface AnalyticsService {
  track: (eventName: string, payload?: Record<string, unknown>) => void;
}

type Dependencies = {
  diaryEntryRepository: DiaryEntryRepository;
  idProvider: IdProvider;
  clock: Clock;
  cloudSyncService?: CloudSyncService | null;
  analytics?: AnalyticsService | null;
};

type CreateDiaryEntryInput = {
  userId: string;
  title: string;
  content: string;
  photoUri: string;
  location?: string | null;
};

export default class CreateDiaryEntry {
  private readonly diaryEntryRepository: DiaryEntryRepository;
  private readonly idProvider: IdProvider;
  private readonly clock: Clock;
  private readonly cloudSyncService: CloudSyncService | null;
  private readonly analytics: AnalyticsService | null;

  constructor({
    diaryEntryRepository,
    idProvider,
    clock,
    cloudSyncService = null,
    analytics = null,
  }: Dependencies) {
    this.diaryEntryRepository = diaryEntryRepository;
    this.idProvider = idProvider;
    this.clock = clock;
    this.cloudSyncService = cloudSyncService;
    this.analytics = analytics;
  }

  async execute({ userId, title, content, photoUri, location }: CreateDiaryEntryInput): Promise<DiaryEntry> {
    const entry = new DiaryEntry({
      id: this.idProvider.generate(),
      userId,
      title,
      content,
      photoUri,
      createdAt: this.clock.now(),
      location,
    });

    await this.diaryEntryRepository.save(entry);
    this.analytics?.track('diary_entry_created', {
      entryId: entry.id,
      userId: entry.userId,
    });
    if (this.cloudSyncService) {
      await this.cloudSyncService.queueEntrySync(entry);
    }
    return entry;
  }
}
