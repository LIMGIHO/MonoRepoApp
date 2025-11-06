import SQLiteDiaryEntryDataSource from '../data/datasources/SQLiteDiaryEntryDataSource';
import DiaryEntryMapper from '../data/models/DiaryEntryMapper';
import DiaryEntryRepositoryImpl from '../data/repositories/DiaryEntryRepositoryImpl';
import CreateDiaryEntry from '../domain/usecases/CreateDiaryEntry';
import ListDiaryEntries from '../domain/usecases/ListDiaryEntries';
import GetDiaryEntry from '../domain/usecases/GetDiaryEntry';
import DeleteDiaryEntry from '../domain/usecases/DeleteDiaryEntry';
import UpdateDiaryEntry from '../domain/usecases/UpdateDiaryEntry';
import CloudSyncStub from '../data/sync/CloudSyncStub';
import AnalyticsStub from '../analytics/AnalyticsStub';

export type AppContainer = {
  useCases: {
    createDiaryEntry: CreateDiaryEntry;
    listDiaryEntries: ListDiaryEntries;
    getDiaryEntry: GetDiaryEntry;
    deleteDiaryEntry: DeleteDiaryEntry;
    updateDiaryEntry: UpdateDiaryEntry;
  };
  repositories: {
    diaryEntryRepository: DiaryEntryRepositoryImpl;
  };
  services: {
    analytics: AnalyticsStub;
    cloudSyncService: CloudSyncStub;
  };
};

const createDefaultContainer = (): AppContainer => {
  const diaryEntryDataSource = new SQLiteDiaryEntryDataSource();
  const diaryEntryMapper = new DiaryEntryMapper();
  const diaryEntryRepository = new DiaryEntryRepositoryImpl({
    dataSource: diaryEntryDataSource,
    mapper: diaryEntryMapper,
  });

  const idProvider = {
    generate: () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
  };

  const clock = {
    now: () => new Date().toISOString(),
  };

  const analytics = new AnalyticsStub({ logger: console });
  const cloudSyncService = new CloudSyncStub({ logger: console });

  const createDiaryEntry = new CreateDiaryEntry({
    diaryEntryRepository,
    idProvider,
    clock,
    cloudSyncService,
    analytics,
  });
  const listDiaryEntries = new ListDiaryEntries({
    diaryEntryRepository,
  });
  const getDiaryEntry = new GetDiaryEntry({
    diaryEntryRepository,
  });
  const deleteDiaryEntry = new DeleteDiaryEntry({
    diaryEntryRepository,
    analytics,
    cloudSyncService,
  });
  const updateDiaryEntry = new UpdateDiaryEntry({
    diaryEntryRepository,
  });

  return {
    useCases: {
      createDiaryEntry,
      listDiaryEntries,
      getDiaryEntry,
      deleteDiaryEntry,
      updateDiaryEntry,
    },
    repositories: {
      diaryEntryRepository,
    },
    services: {
      analytics,
      cloudSyncService,
    },
  };
};

export default createDefaultContainer;
