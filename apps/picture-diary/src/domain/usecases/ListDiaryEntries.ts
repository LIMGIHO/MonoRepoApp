import { DiaryEntry } from '../entities/DiaryEntry';
import DiaryEntryRepository from '../repositories/DiaryEntryRepository';

type Dependencies = {
  diaryEntryRepository: DiaryEntryRepository;
};

type ListDiaryEntriesInput = {
  userId: string;
};

export default class ListDiaryEntries {
  private readonly diaryEntryRepository: DiaryEntryRepository;

  constructor({ diaryEntryRepository }: Dependencies) {
    this.diaryEntryRepository = diaryEntryRepository;
  }

  async execute({ userId }: ListDiaryEntriesInput): Promise<DiaryEntry[]> {
    if (!userId) {
      throw new Error('ListDiaryEntries requires a userId');
    }
    return this.diaryEntryRepository.listByUser(userId);
  }
}
