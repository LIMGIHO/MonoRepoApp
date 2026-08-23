type PreferenceStorage = {
  getPreference(key: string): Promise<string | null>;
  setPreference(key: string, value: string): Promise<void>;
};

const GUEST_ID_KEY = 'guest_identity_id';

export class GuestIdentityStore {
  constructor(
    private readonly storage: PreferenceStorage,
    private readonly createUuid: () => string,
  ) {}

  async get(): Promise<string | null> {
    return this.storage.getPreference(GUEST_ID_KEY);
  }

  async clear(): Promise<void> {
    await this.storage.setPreference(GUEST_ID_KEY, '');
  }

  async getOrCreate(): Promise<string> {
    const existing = await this.get();
    if (existing) {
      return existing;
    }

    const guestId = `guest-${this.createUuid()}`;
    await this.storage.setPreference(GUEST_ID_KEY, guestId);
    return guestId;
  }
}
