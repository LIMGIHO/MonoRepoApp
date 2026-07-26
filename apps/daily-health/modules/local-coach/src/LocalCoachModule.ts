import { DeviceEventEmitter, NativeModules } from 'react-native';

export type NativeModelState = {
  state: 'READY' | 'MISSING' | 'DOWNLOADING' | 'BLOCKED' | 'FAILED';
  modelName?: string;
  bytesDownloaded?: number;
  bytesTotal?: number;
  bytesPerSecond?: number;
  noticeUrl?: string;
  reasons?: ('ABI' | 'RAM' | 'STORAGE' | 'ANDROID_VERSION')[];
  code?: 'MANIFEST' | 'NETWORK' | 'CHECKSUM' | 'INITIALIZATION';
  recoverable?: boolean;
};

type Subscription = { remove(): void };

type LocalCoachNativeModule = {
  getState(): Promise<NativeModelState>;
  downloadModel(): Promise<void>;
  generate(prompt: string): Promise<string>;
  deleteModel(): Promise<void>;
};

const nativeModule = NativeModules.LocalCoach as LocalCoachNativeModule | undefined;

const unavailable = (): NativeModelState => ({
  state: 'BLOCKED',
  reasons: ['ANDROID_VERSION'],
});

export default {
  getState: (): Promise<NativeModelState> => nativeModule?.getState() ?? Promise.resolve(unavailable()),
  downloadModel: (): Promise<void> => nativeModule?.downloadModel() ?? Promise.reject(new Error('로컬 AI 모델을 사용할 수 없습니다.')),
  generate: (prompt: string): Promise<string> => nativeModule?.generate(prompt) ?? Promise.reject(new Error('로컬 AI 모델을 사용할 수 없습니다.')),
  deleteModel: (): Promise<void> => nativeModule?.deleteModel() ?? Promise.reject(new Error('로컬 AI 모델을 사용할 수 없습니다.')),
  subscribeDownloadProgress: (listener: (progress: NativeModelState) => void): Subscription => {
    if (!nativeModule) return { remove: () => undefined };
    return DeviceEventEmitter.addListener('LocalCoachDownloadProgress', listener);
  },
  subscribeTokens: (listener: (token: string) => void): Subscription => {
    if (!nativeModule) return { remove: () => undefined };
    return DeviceEventEmitter.addListener('LocalCoachToken', ({ token }: { token: string }) => listener(token));
  },
};
