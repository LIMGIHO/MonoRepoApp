export type StartMode = 'timer' | 'workout';

type PreferenceStorage = {
  getPreference(key: string): Promise<string | null>;
  setPreference(key: string, value: string): Promise<void>;
};

const START_MODE_KEY = 'start_mode';

export class StartModeStore {
  constructor(private readonly storage: PreferenceStorage) {}

  async get(): Promise<StartMode | null> {
    const value = await this.storage.getPreference(START_MODE_KEY);
    return value === 'timer' || value === 'workout' ? value : null;
  }

  async set(mode: StartMode): Promise<void> {
    await this.storage.setPreference(START_MODE_KEY, mode);
  }
}
