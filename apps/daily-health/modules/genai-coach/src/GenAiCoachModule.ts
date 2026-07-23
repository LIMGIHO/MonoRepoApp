import { requireOptionalNativeModule } from 'expo';

type GenAiCoachNativeModule = {
  getStatus(): Promise<string>;
  download(): Promise<void>;
  generate(prompt: string): Promise<string>;
};

const nativeModule = requireOptionalNativeModule<GenAiCoachNativeModule>('GenAiCoach');

export default {
  getStatus: (): Promise<string> => nativeModule?.getStatus() ?? Promise.resolve('UNAVAILABLE'),
  download: (): Promise<void> => nativeModule?.download() ?? Promise.reject(new Error('온디바이스 AI를 지원하지 않는 기기입니다.')),
  generate: (prompt: string): Promise<string> => nativeModule?.generate(prompt) ?? Promise.reject(new Error('온디바이스 AI를 사용할 수 없습니다.')),
};
