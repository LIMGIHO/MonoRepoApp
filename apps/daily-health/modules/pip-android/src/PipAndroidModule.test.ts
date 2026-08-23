import { readFileSync } from 'node:fs';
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

  it('세션 종료 시 네이티브 알람과 진동을 함께 중지한다', () => {
    const source = readFileSync('modules/pip-android/android/src/main/java/expo/modules/pipandroid/PipOverlayController.kt', 'utf8');
    const deactivation = source.slice(source.indexOf('fun setSessionActive'), source.indexOf('fun updateState'));

    expect(deactivation).toContain('stopActiveAlarm()');
  });

  it('네이티브 휴식 알람도 미디어 볼륨 스트림을 사용한다', () => {
    const source = readFileSync('modules/pip-android/android/src/main/java/expo/modules/pipandroid/PipOverlayController.kt', 'utf8');
    const audioAttributes = source.slice(source.indexOf('private val alarmAudioAttributes'), source.indexOf('private fun requestTransientFocus'));

    expect(audioAttributes).toContain('AudioAttributes.USAGE_MEDIA');
    expect(audioAttributes).not.toContain('AudioAttributes.USAGE_ALARM');
  });

  it('네이티브 휴식 알람에 앱 내 볼륨 배율을 적용한다', () => {
    const source = readFileSync('modules/pip-android/android/src/main/java/expo/modules/pipandroid/PipOverlayController.kt', 'utf8');
    const playerSetup = source.slice(source.indexOf('private fun playAlarmIfNeeded'), source.indexOf('private fun resolveAlarmResId'));

    expect(source).toContain('fun setAlarmSettings(soundEnabled: Boolean, vibrationMs: Long, volume: Double)');
    expect(playerSetup).toContain('player.setVolume(alarmVolume, alarmVolume)');
  });
});
