import { NativeModule, requireOptionalNativeModule } from 'expo';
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

// PIP is an optional Android enhancement. The workout screen must still run when it is unavailable.
const PipAndroid = requireOptionalNativeModule<PipAndroidModule>('PipAndroid');
const emitter = PipAndroid ? new EventEmitter(PipAndroid) : null;

export default {
  enterPipMode(width: number, height: number): boolean {
    return PipAndroid?.enterPipMode(width, height) ?? false;
  },
  setAutoEnterEnabled(enabled: boolean): boolean {
    return PipAndroid?.setAutoEnterEnabled(enabled) ?? false;
  },
  isInPipMode(): boolean {
    return PipAndroid?.isInPipMode() ?? false;
  },
  setSessionActive(enabled: boolean): void {
    PipAndroid?.setSessionActive(enabled);
  },
  updatePipState(nextSetLabel: string, remainingSeconds: number | null, hasPendingSets: boolean): void {
    PipAndroid?.updatePipState(nextSetLabel, remainingSeconds, hasPendingSets);
  },
  setPipActionsEnabled(enabled: boolean): void {
    PipAndroid?.setPipActionsEnabled(enabled);
  },
  setAlarmSettings(soundEnabled: boolean, vibrationMs: number): void {
    PipAndroid?.setAlarmSettings(soundEnabled, vibrationMs);
  },
  getAndClearLastAlarmAt(): number | null {
    return PipAndroid?.getAndClearLastAlarmAt() ?? null;
  },
  addListener(eventName: string, listener: (event: any) => void) {
    return emitter ? (emitter as any).addListener(eventName, listener) : undefined;
  },
  removeAllListeners(eventName: string) {
    if (emitter) {
      (emitter as any).removeAllListeners(eventName);
    }
  }
};
