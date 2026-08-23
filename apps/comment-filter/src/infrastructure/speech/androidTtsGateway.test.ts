import { beforeEach, describe, expect, it, vi } from 'vitest';

const nativeStart = vi.fn();
const nativeAppend = vi.fn();
const nativeReorder = vi.fn();
const nativePause = vi.fn();
const nativeResume = vi.fn();
const nativeStop = vi.fn();
const nativeNext = vi.fn();
const nativePrevious = vi.fn();
const remove = vi.fn();
let platform = 'android';

vi.mock('react-native', () => ({
  get Platform() {
    return { OS: platform };
  },
  NativeModules: {
    CommentFilterTtsPlayback: {
      start: nativeStart,
      append: nativeAppend,
      reorder: nativeReorder,
      pause: nativePause,
      resume: nativeResume,
      stop: nativeStop,
      next: nativeNext,
      previous: nativePrevious,
    },
  },
  NativeEventEmitter: class {
    addListener = vi.fn(() => ({ remove }));
  },
}));

describe('androidTtsGateway', () => {
  beforeEach(() => {
    platform = 'android';
    vi.clearAllMocks();
  });

  it('Android가 아니면 시작 요청을 거부한다', async () => {
    platform = 'ios';
    const { createAndroidTtsGateway } = await import('./androidTtsGateway');
    await expect(createAndroidTtsGateway().start({ items: [], startIndex: 0, rate: 0.95 })).rejects.toThrow(
      'Android에서만 낭독을 지원합니다.'
    );
  });

  it('전체 낭독 큐를 네이티브 모듈에 전달한다', async () => {
    const { createAndroidTtsGateway } = await import('./androidTtsGateway');
    await createAndroidTtsGateway().start({
      items: [{ id: 'post-1', title: '첫 글', utterances: ['본문'] }],
      startIndex: 0,
      rate: 0.95,
    });
    expect(nativeStart).toHaveBeenCalledWith('[{"id":"post-1","title":"첫 글","utterances":["본문"]}]', 0, 0.95);
  });

  it('재생 중인 큐 끝에 새 글을 추가한다', async () => {
    const { createAndroidTtsGateway } = await import('./androidTtsGateway');
    await createAndroidTtsGateway().append({ id: 'post-2', title: '둘째 글', utterances: ['다음 본문'] });

    expect(nativeAppend).toHaveBeenCalledWith('[{"id":"post-2","title":"둘째 글","utterances":["다음 본문"]}]');
  });

  it('바뀐 목록 순서를 네이티브 큐에 그대로 전달한다', async () => {
    const { createAndroidTtsGateway } = await import('./androidTtsGateway');
    await createAndroidTtsGateway().reorder([
      { id: 'post-2', title: '둘째 글', utterances: ['다음 본문'] },
      { id: 'post-1', title: '첫 글', utterances: ['본문'] },
    ]);

    expect(nativeReorder).toHaveBeenCalledWith(
      '[{"id":"post-2","title":"둘째 글","utterances":["다음 본문"]},{"id":"post-1","title":"첫 글","utterances":["본문"]}]'
    );
  });

  it('일시정지와 재개 명령을 네이티브 모듈에 전달한다', async () => {
    const { createAndroidTtsGateway } = await import('./androidTtsGateway');
    const gateway = createAndroidTtsGateway();

    await gateway.pause();
    await gateway.resume();

    expect(nativePause).toHaveBeenCalledOnce();
    expect(nativeResume).toHaveBeenCalledOnce();
  });

  it('구독 해제 시 네이티브 이벤트 리스너를 해제한다', async () => {
    const { createAndroidTtsGateway } = await import('./androidTtsGateway');
    const unsubscribe = createAndroidTtsGateway().subscribe(() => {});
    unsubscribe();
    expect(remove).toHaveBeenCalledOnce();
  });
});
