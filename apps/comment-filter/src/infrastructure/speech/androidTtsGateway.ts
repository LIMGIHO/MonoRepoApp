import { NativeEventEmitter, NativeModules, Platform } from 'react-native';

export type TtsPlaybackItem = {
  id: string;
  title: string;
  utterances: string[];
  transitionCue?: string;
};

export type TtsPlaybackEvent = {
  state: 'idle' | 'playing' | 'paused' | 'stopped' | 'error';
  currentIndex: number;
  /** 재생 중인 글의 id. 목록 순서가 바뀔 수 있어 위치보다 이 값이 우선이다. */
  currentId: string;
  currentUtteranceIndex: number;
  currentUtteranceCount: number;
  title?: string;
  error?: string;
};

type NativeTtsModule = {
  start(itemsJson: string, startIndex: number, rate: number): Promise<void>;
  append(itemsJson: string): Promise<void>;
  reorder(itemsJson: string): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
};

export type AndroidTtsGateway = {
  start(input: { items: TtsPlaybackItem[]; startIndex: number; rate: number }): Promise<void>;
  append(item: TtsPlaybackItem): Promise<void>;
  reorder(items: TtsPlaybackItem[]): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  subscribe(listener: (event: TtsPlaybackEvent) => void): () => void;
};

function getNativeModule(): NativeTtsModule {
  if (Platform.OS !== 'android') throw new Error('Android에서만 낭독을 지원합니다.');
  const module = NativeModules.CommentFilterTtsPlayback as NativeTtsModule | undefined;
  if (!module) throw new Error('낭독 서비스를 불러오지 못했습니다. 앱을 다시 설치해 주세요.');
  return module;
}

function parseEvent(value: unknown): TtsPlaybackEvent {
  const raw = value && typeof value === 'object' ? (value as Partial<TtsPlaybackEvent>) : {};
  const state = raw.state;
  if (state !== 'idle' && state !== 'playing' && state !== 'paused' && state !== 'stopped' && state !== 'error') {
    return {
      state: 'error',
      currentIndex: -1,
      currentId: '',
      currentUtteranceIndex: 0,
      currentUtteranceCount: 0,
      error: '낭독 상태를 해석하지 못했습니다.',
    };
  }
  return {
    state,
    currentIndex: typeof raw.currentIndex === 'number' ? raw.currentIndex : -1,
    currentId: typeof raw.currentId === 'string' ? raw.currentId : '',
    currentUtteranceIndex: typeof raw.currentUtteranceIndex === 'number' ? raw.currentUtteranceIndex : 0,
    currentUtteranceCount: typeof raw.currentUtteranceCount === 'number' ? raw.currentUtteranceCount : 0,
    title: typeof raw.title === 'string' ? raw.title : undefined,
    error: typeof raw.error === 'string' ? raw.error : undefined,
  };
}

export function createAndroidTtsGateway(): AndroidTtsGateway {
  return {
    async start({ items, startIndex, rate }) {
      await getNativeModule().start(JSON.stringify(items), startIndex, rate);
    },
    async append(item) {
      await getNativeModule().append(JSON.stringify([item]));
    },
  async reorder(items) {
      await getNativeModule().reorder(JSON.stringify(items));
    },
    async pause() {
      await getNativeModule().pause();
    },
    async resume() {
      await getNativeModule().resume();
    },
    async stop() {
      await getNativeModule().stop();
    },
    async next() {
      await getNativeModule().next();
    },
    async previous() {
      await getNativeModule().previous();
    },
    subscribe(listener) {
      const nativeModule = getNativeModule();
      const subscription = new NativeEventEmitter(nativeModule as never).addListener(
        'CommentFilterTtsPlaybackState',
        (event) => listener(parseEvent(event))
      );
      return () => subscription.remove();
    },
  };
}
