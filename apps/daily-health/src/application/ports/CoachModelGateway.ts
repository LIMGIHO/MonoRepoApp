export type CoachModelState =
  | { kind: 'ready' }
  | { kind: 'missing'; modelName: string; bytesTotal: number; noticeUrl: string }
  | { kind: 'downloading'; bytesDownloaded: number; bytesTotal: number; bytesPerSecond: number }
  | { kind: 'blocked'; reasons: CoachModelBlockReason[] }
  | { kind: 'failed'; code: CoachModelFailureCode; recoverable: boolean };

export type CoachModelBlockReason = 'ABI' | 'RAM' | 'STORAGE' | 'ANDROID_VERSION';
export type CoachModelFailureCode = 'MANIFEST' | 'NETWORK' | 'CHECKSUM' | 'INITIALIZATION';

export interface CoachModelGateway {
  getState(): Promise<CoachModelState>;
  downloadModel(): Promise<void>;
  generate(prompt: string, onToken: (token: string) => void): Promise<string>;
  deleteModel(): Promise<void>;
}
