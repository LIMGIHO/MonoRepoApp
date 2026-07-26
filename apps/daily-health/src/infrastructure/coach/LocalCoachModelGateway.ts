import type { CoachModelGateway, CoachModelState } from '../../application/ports/CoachModelGateway';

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

export interface LocalCoachNativeModule {
  getState(): Promise<NativeModelState>;
  downloadModel(): Promise<void>;
  generate(prompt: string): Promise<string>;
  deleteModel(): Promise<void>;
  subscribeDownloadProgress(listener: (progress: NativeModelState) => void): Subscription;
  subscribeTokens(listener: (token: string) => void): Subscription;
}

const fromNativeState = (state: NativeModelState): CoachModelState => {
  switch (state.state) {
    case 'READY':
      return { kind: 'ready' };
    case 'MISSING':
      return {
        kind: 'missing',
        modelName: state.modelName ?? 'Qwen2.5 1.5B Instruct',
        bytesTotal: state.bytesTotal ?? 0,
        noticeUrl: state.noticeUrl ?? 'https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct',
      };
    case 'DOWNLOADING':
      return {
        kind: 'downloading',
        bytesDownloaded: state.bytesDownloaded ?? 0,
        bytesTotal: state.bytesTotal ?? 0,
        bytesPerSecond: state.bytesPerSecond ?? 0,
      };
    case 'BLOCKED':
      return { kind: 'blocked', reasons: state.reasons ?? [] };
    case 'FAILED':
      return {
        kind: 'failed',
        code: state.code ?? 'INITIALIZATION',
        recoverable: state.recoverable ?? true,
      };
  }
};

export class LocalCoachModelGateway implements CoachModelGateway {
  constructor(private readonly native: LocalCoachNativeModule) {}

  async getState(): Promise<CoachModelState> {
    return fromNativeState(await this.native.getState());
  }

  downloadModel(): Promise<void> {
    return this.native.downloadModel();
  }

  async generate(prompt: string, onToken: (token: string) => void): Promise<string> {
    const subscription = this.native.subscribeTokens(onToken);
    try {
      return await this.native.generate(prompt);
    } finally {
      subscription.remove();
    }
  }

  deleteModel(): Promise<void> {
    return this.native.deleteModel();
  }
}

export { fromNativeState };
