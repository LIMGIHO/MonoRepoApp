import { DiaryEntry } from '../../domain/entities/DiaryEntry';

type Logger = {
  info?: (...args: unknown[]) => void;
};

type Dependencies = {
  logger?: Logger;
};

class CloudSyncStub {
  private readonly logger: Logger;

  constructor({ logger = console }: Dependencies = {}) {
    this.logger = logger;
  }

  async queueEntrySync(entry: DiaryEntry): Promise<void> {
    this.logger.info?.('[CloudSyncStub] queueEntrySync', entry?.id);
  }

  async queueEntryDeletion(entryId: string): Promise<void> {
    this.logger.info?.('[CloudSyncStub] queueEntryDeletion', entryId);
  }

  async performSync(): Promise<void> {
    this.logger.info?.('[CloudSyncStub] performSync - no-op placeholder');
  }
}

export default CloudSyncStub;
