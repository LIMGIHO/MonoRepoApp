import { DeviceEventEmitter, NativeModules } from 'react-native';

export type CoachModelDownloadProgress = {
  state: 'STARTED' | 'PROGRESS' | 'COMPLETED' | 'FAILED';
  bytesDownloaded: number;
  bytesTotal: number;
};

type Subscription = { remove(): void };

type GenAiCoachNativeModule = {
  getStatus(): Promise<string>;
  download(): Promise<void>;
  generate(prompt: string): Promise<string>;
};

// GenAiCoach is registered through a ReactPackage, not Expo Modules.
const nativeModule = NativeModules.GenAiCoach as GenAiCoachNativeModule | undefined;
const progressEventName = 'GenAiCoachDownloadProgress';

export default {
  getStatus: (): Promise<string> => nativeModule?.getStatus() ?? Promise.resolve('UNAVAILABLE'),
  download: (): Promise<void> => nativeModule?.download() ?? Promise.reject(new Error('온디바이스 AI를 지원하지 않는 기기입니다.')),
  subscribeDownloadProgress: (listener: (progress: CoachModelDownloadProgress) => void): Subscription => (
    DeviceEventEmitter.addListener(progressEventName, listener)
  ),
  generate: (prompt: string): Promise<string> => nativeModule?.generate(prompt) ?? Promise.reject(new Error('온디바이스 AI를 사용할 수 없습니다.')),
};
