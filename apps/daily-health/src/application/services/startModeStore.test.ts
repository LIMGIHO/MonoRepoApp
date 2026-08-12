import { describe, expect, it, vi } from 'vitest';

import { StartModeStore } from './startModeStore';

describe('StartModeStore', () => {
  it('returns null for an unset or malformed saved mode', async () => {
    const storage = { getPreference: vi.fn().mockResolvedValue('invalid'), setPreference: vi.fn() };

    await expect(new StartModeStore(storage).get()).resolves.toBeNull();
  });

  it('persists only timer or workout as a start mode', async () => {
    const storage = { getPreference: vi.fn(), setPreference: vi.fn().mockResolvedValue(undefined) };
    const store = new StartModeStore(storage);

    await store.set('timer');

    expect(storage.setPreference).toHaveBeenCalledWith('start_mode', 'timer');
  });
});
