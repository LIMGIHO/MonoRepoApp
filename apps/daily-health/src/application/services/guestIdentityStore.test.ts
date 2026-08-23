import { describe, expect, it, vi } from 'vitest';

import { GuestIdentityStore } from './guestIdentityStore';

describe('GuestIdentityStore', () => {
  it('keeps one generated guest ID for later restores', async () => {
    const storage = {
      getPreference: vi.fn().mockResolvedValue(null),
      setPreference: vi.fn().mockResolvedValue(undefined),
    };
    const store = new GuestIdentityStore(storage, () => 'uuid-1');

    await expect(store.getOrCreate()).resolves.toBe('guest-uuid-1');
    expect(storage.setPreference).toHaveBeenCalledWith('guest_identity_id', 'guest-uuid-1');
  });

  it('restores a saved ID without generating another guest', async () => {
    const storage = {
      getPreference: vi.fn().mockResolvedValue('guest-uuid-1'),
      setPreference: vi.fn(),
    };
    const generator = vi.fn(() => 'uuid-2');

    await expect(new GuestIdentityStore(storage, generator).get()).resolves.toBe('guest-uuid-1');
    expect(generator).not.toHaveBeenCalled();
  });

  it('clears the saved ID when the guest signs out', async () => {
    const storage = {
      getPreference: vi.fn().mockResolvedValue('guest-uuid-1'),
      setPreference: vi.fn().mockResolvedValue(undefined),
    };
    const store = new GuestIdentityStore(storage, () => 'uuid-2');

    await store.clear();

    expect(storage.setPreference).toHaveBeenCalledWith('guest_identity_id', '');
  });
});
