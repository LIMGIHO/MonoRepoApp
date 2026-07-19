import { describe, expect, it, vi } from 'vitest';

const addListener = vi.fn();

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => null
}));

vi.mock('expo-modules-core', () => ({
  EventEmitter: class {
    addListener = addListener;
    removeAllListeners = vi.fn();
  }
}));

describe('PipAndroidModule', () => {
  it('keeps the app runnable when the Android native module is unavailable', async () => {
    const { default: PipAndroid } = await import('./PipAndroidModule');

    expect(PipAndroid.enterPipMode(16, 9)).toBe(false);
    expect(PipAndroid.isInPipMode()).toBe(false);
    expect(PipAndroid.getAndClearLastAlarmAt()).toBeNull();
    expect(() => PipAndroid.setSessionActive(true)).not.toThrow();
    expect(() => PipAndroid.addListener('onPipAction', vi.fn())).not.toThrow();
    expect(addListener).not.toHaveBeenCalled();
  });
});
