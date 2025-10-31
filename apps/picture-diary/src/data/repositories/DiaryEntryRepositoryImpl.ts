import { DiaryEntry } from '../../domain/entities/DiaryEntry';
import DiaryEntryRepository from '../../domain/repositories/DiaryEntryRepository';
import DiaryEntryMapper from '../models/DiaryEntryMapper';
import SQLiteDiaryEntryDataSource from '../datasources/SQLiteDiaryEntryDataSource';

type Dependencies = {
  dataSource: SQLiteDiaryEntryDataSource;
  mapper: DiaryEntryMapper;
};

class DiaryEntryRepositoryImpl extends DiaryEntryRepository {
  private readonly dataSource: SQLiteDiaryEntryDataSource;
  private readonly mapper: DiaryEntryMapper;

  constructor({ dataSource, mapper }: Dependencies) {
    super();
    this.dataSource = dataSource;
    this.mapper = mapper;
  }

  async save(entry: DiaryEntry): Promise<DiaryEntry> {
    const record = this.mapper.toRecord(entry);
    await this.dataSource.save(record);
    return entry;
  }

  async findById(id: string): Promise<DiaryEntry | null> {
    const record = await this.dataSource.findById(id);
    return record ? this.mapper.toEntity(record) : null;
  }

  async listByUser(userId: string): Promise<DiaryEntry[]> {
    const records = await this.dataSource.listByUser(userId);
    return records.map((record) => this.mapper.toEntity(record));
  }

  async delete(entryId: string): Promise<void> {
    await this.dataSource.delete(entryId);
  }
}

export default DiaryEntryRepositoryImpl;
