import { DiaryEntry } from '../entities/DiaryEntry';
import DiaryEntryRepository from '../repositories/DiaryEntryRepository';

type Dependencies = {
  diaryEntryRepository: DiaryEntryRepository;
};

type GetDiaryEntryInput = {
  entryId: string;
};

export default class GetDiaryEntry {
  private readonly diaryEntryRepository: DiaryEntryRepository;

  constructor({ diaryEntryRepository }: Dependencies) {
    this.diaryEntryRepository = diaryEntryRepository;
  }

  async execute({ entryId }: GetDiaryEntryInput): Promise<DiaryEntry | null> {
    if (!entryId) {
      throw new Error('GetDiaryEntry requires an entryId');
    }
    return this.diaryEntryRepository.findById(entryId);
  }
}
