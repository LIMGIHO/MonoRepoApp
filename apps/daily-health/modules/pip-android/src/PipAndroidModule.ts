import { NativeModule, requireNativeModule } from 'expo';
import { EventEmitter } from 'expo-modules-core';

import { PipAndroidModuleEvents } from './PipAndroid.types';

declare class PipAndroidModule extends NativeModule<PipAndroidModuleEvents> {
  enterPipMode(width: number, height: number): boolean;
  setAutoEnterEnabled(enabled: boolean): boolean;
  isInPipMode(): boolean;
  setSessionActive(enabled: boolean): void;
  updatePipState(nextSetLabel: string, remainingSeconds: number | null, hasPendingSets: boolean): void;
  setPipActionsEnabled(enabled: boolean): void;
  setAlarmSettings(soundEnabled: boolean, vibrationMs: number): void;
  getAndClearLastAlarmAt(): number | null;
}

// This call loads the native module object from the JSI.
const PipAndroid = requireNativeModule<PipAndroidModule>('PipAndroid');
const emitter = new EventEmitter(PipAndroid);

export default {
  enterPipMode(width: number, height: number): boolean {
    return PipAndroid.enterPipMode(width, height);
  },
  setAutoEnterEnabled(enabled: boolean): boolean {
    return PipAndroid.setAutoEnterEnabled(enabled);
  },
  isInPipMode(): boolean {
    return PipAndroid.isInPipMode();
  },
  setSessionActive(enabled: boolean): void {
    PipAndroid.setSessionActive(enabled);
  },
  updatePipState(nextSetLabel: string, remainingSeconds: number | null, hasPendingSets: boolean): void {
    PipAndroid.updatePipState(nextSetLabel, remainingSeconds, hasPendingSets);
  },
  setPipActionsEnabled(enabled: boolean): void {
    PipAndroid.setPipActionsEnabled(enabled);
  },
  setAlarmSettings(soundEnabled: boolean, vibrationMs: number): void {
    PipAndroid.setAlarmSettings(soundEnabled, vibrationMs);
  },
  getAndClearLastAlarmAt(): number | null {
    return PipAndroid.getAndClearLastAlarmAt();
  },
  addListener(eventName: string, listener: (event: any) => void) {
    return (emitter as any).addListener(eventName, listener);
  },
  removeAllListeners(eventName: string) {
    (emitter as any).removeAllListeners(eventName);
  }
};
