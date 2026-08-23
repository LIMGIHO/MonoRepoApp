# 댓글필터 재생 복원 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 댓글필터의 저장 목록을 앱 재실행 후 복원하고, 낭독을 문장 위치에서 일시정지·재개하며, 통화나 오디오 포커스 손실 때 자동 일시정지·재개한다.

**Architecture:** 기존 AsyncStorage 읽기 목록과 Android `TextToSpeech` 포그라운드 서비스를 유지한다. TypeScript 게이트웨이는 `pause`·`resume`과 `paused` 이벤트를 노출하고, Android 서비스는 한 번에 한 문장만 TTS 큐에 넣어 재개 위치를 정확히 관리한다. React Native 화면은 `playing`/`paused` 세션을 표시하고 헤더에서 재생 여부와 무관하게 목록을 연다.

**Tech Stack:** React Native 0.79, Expo 53, TypeScript, Vitest, Kotlin, Android TextToSpeech, AudioManager, AsyncStorage.

## Global Constraints

- Android `TextToSpeech` 포그라운드 서비스를 계속 사용한다.
- 클라우드 TTS, 새 서버, 별도 미디어 재생 라이브러리는 추가하지 않는다.
- 사용자가 누른 일시정지는 현재 발화가 끝난 뒤 적용한다.
- 전화 수신으로 인한 오디오 포커스 손실은 즉시 음성을 멈추고 `paused` 상태로 전환한다.
- 사용자가 직접 일시정지한 경우 오디오 포커스 회복만으로 자동 재개하지 않는다.
- 앱 재실행 시 읽기 목록은 복원하지만 낭독은 자동 시작하지 않는다.
- 기존 `@comment-filter/reading-list/v1` 저장 키와 목록 JSON 구조를 유지한다.
- 루트 작업 트리의 다른 앱 변경 사항은 수정하거나 스테이징하지 않는다.

---

## Task 1: 목록 복원과 헤더 진입 경로 고정

**Files:**
- Modify: `apps/comment-filter/src/domain/reader/readingList.ts`
- Test: `apps/comment-filter/src/domain/reader/readingList.test.ts`
- Modify: `apps/comment-filter/src/application/reader/readerActionLayout.ts`
- Test: `apps/comment-filter/src/application/reader/readerActionLayout.test.ts`

**Interfaces:**
- Produces: `normalizeReadingListState`가 `author: ''` 또는 author 누락 항목을 유효한 `ReadingListItem`으로 반환한다.
- Produces: `getReaderActionLayout`이 페이지 종류와 무관하게 `showHeaderReadingList: true`를 반환한다.

- [ ] **Step 1: 빈 작성자 복원 테스트 작성**

`readingList.test.ts`에 다음 테스트를 추가한다.

```ts
it('작성자가 비어 있는 저장 글도 복원한다', () => {
  expect(normalizeReadingListState({
    items: [{
      id: 'post-1',
      url: 'https://m.blog.naver.com/blog/1',
      title: '작성자 없는 글',
      author: '',
      content: '본문',
      addedAt: 1,
    }],
    currentIndex: 0,
  })).toMatchObject({
    items: [{ id: 'post-1', author: '' }],
    currentIndex: 0,
  });
});
```

- [ ] **Step 2: 테스트가 현재 구현에서 실패하는지 확인**

Run: `pnpm --filter comment-filter exec vitest run src/domain/reader/readingList.test.ts`

Expected: FAIL because the current normalizer rejects an empty `author`.

- [ ] **Step 3: 복원 검증을 필수 필드와 선택 필드로 분리**

`normalizeReadingListState`의 문자열 검증을 다음 규칙으로 바꾼다.

```ts
const requiredStrings = [candidate.id, candidate.url, candidate.title, candidate.content];
const hasRequiredStrings = requiredStrings.every(
  (field) => typeof field === 'string' && field.trim().length > 0
);
if (!hasRequiredStrings || typeof candidate.addedAt !== 'number') return false;

return {
  ...candidate,
  author: typeof candidate.author === 'string' ? candidate.author : '',
};
```

기존의 `ReadingListItem` 타입과 저장 키는 바꾸지 않는다.

- [ ] **Step 4: 헤더 목록 버튼 노출 테스트 작성**

`readerActionLayout.test.ts`에 다음 회귀 테스트를 추가한다.

```ts
it('재생하지 않는 게시글에서도 읽기 목록 헤더 버튼을 표시한다', () => {
  expect(getReaderActionLayout({ pageKind: 'post', canUsePostListActions: false })).toMatchObject({
    showHeaderReadingList: true,
  });
});
```

- [ ] **Step 5: 헤더 목록 액션을 항상 활성화**

`getReaderActionLayout`의 `showHeaderReadingList`를 `true`로 반환한다. 게시글 목록에서 기존 `듣기 담기`와 겹치지 않도록 기존 액션 순서와 각 액션의 의미는 유지한다.

- [ ] **Step 6: 관련 테스트 통과 확인**

Run: `pnpm --filter comment-filter exec vitest run src/domain/reader/readingList.test.ts src/application/reader/readerActionLayout.test.ts`

Expected: PASS.

- [ ] **Step 7: 커밋**

```bash
git add apps/comment-filter/src/domain/reader/readingList.ts apps/comment-filter/src/domain/reader/readingList.test.ts apps/comment-filter/src/application/reader/readerActionLayout.ts apps/comment-filter/src/application/reader/readerActionLayout.test.ts
git commit -m "fix(comment-filter): restore saved reading lists"
```

## Task 2: TypeScript 낭독 계약과 미니 플레이어 상태

**Files:**
- Modify: `apps/comment-filter/src/infrastructure/speech/androidTtsGateway.ts`
- Test: `apps/comment-filter/src/infrastructure/speech/androidTtsGateway.test.ts`
- Modify: `apps/comment-filter/src/interfaces/reader/components/ReaderMiniPlayer.tsx`
- Modify: `apps/comment-filter/src/application/reader/readingListItemActions.ts`
- Test: `apps/comment-filter/src/application/reader/readingListItemActions.test.ts`

**Interfaces:**
- Produces: `AndroidTtsGateway.pause(): Promise<void>` and `resume(): Promise<void>`.
- Produces: `TtsPlaybackEvent.state` accepts `'paused'`.
- Consumes: `ReaderMiniPlayer` receives `isPlaying`, `isPaused`, and one `onTogglePlayback` callback.

- [ ] **Step 1: 게이트웨이 테스트에 네이티브 명령 추가**

테스트 mock에 `nativePause`와 `nativeResume`을 추가하고 다음 테스트를 작성한다.

```ts
it('일시정지와 재개 명령을 네이티브 모듈에 전달한다', async () => {
  const { createAndroidTtsGateway } = await import('./androidTtsGateway');
  const gateway = createAndroidTtsGateway();

  await gateway.pause();
  await gateway.resume();

  expect(nativePause).toHaveBeenCalledOnce();
  expect(nativeResume).toHaveBeenCalledOnce();
});
```

- [ ] **Step 2: 테스트가 현재 구현에서 실패하는지 확인**

Run: `pnpm --filter comment-filter exec vitest run src/infrastructure/speech/androidTtsGateway.test.ts`

Expected: FAIL because the gateway has no `pause` or `resume` method.

- [ ] **Step 3: 게이트웨이와 이벤트 상태 확장**

다음 계약을 적용한다.

```ts
export type TtsPlaybackEvent = {
  state: 'idle' | 'playing' | 'paused' | 'stopped' | 'error';
  currentIndex: number;
  currentId: string;
  currentUtteranceIndex: number;
  currentUtteranceCount: number;
  title?: string;
  error?: string;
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
```

각 메서드는 `getNativeModule().pause()` 또는 `resume()`을 호출한다. `parseEvent`는 `paused`를 허용한다.

- [ ] **Step 4: 미니 플레이어 라벨 테스트 및 구현**

`ReaderMiniPlayer`에 `isPaused`를 추가하고 재생 중이면 일시정지 아이콘·접근성 라벨, 일시정지 중이면 재생 아이콘·라벨을 표시한다. `isPlaying`은 재생 세션 존재 여부로 유지해 목록과 버튼이 사라지지 않게 한다.

```tsx
<Text style={[styles.controlIcon, isPlaying && !isPaused && styles.stopIcon]}>
  {isPlaying && !isPaused ? 'Ⅱ' : '▶'}
</Text>
```

`readingListItemActions.ts`의 현재 항목 라벨도 `낭독 일시정지`와 `낭독 재개`를 구분할 수 있도록 순수 함수로 확장하고 테스트한다.

- [ ] **Step 5: 관련 테스트 통과 확인**

Run: `pnpm --filter comment-filter exec vitest run src/infrastructure/speech/androidTtsGateway.test.ts src/application/reader/readingListItemActions.test.ts`

Expected: PASS.

- [ ] **Step 6: 커밋**

```bash
git add apps/comment-filter/src/infrastructure/speech/androidTtsGateway.ts apps/comment-filter/src/infrastructure/speech/androidTtsGateway.test.ts apps/comment-filter/src/interfaces/reader/components/ReaderMiniPlayer.tsx apps/comment-filter/src/application/reader/readingListItemActions.ts apps/comment-filter/src/application/reader/readingListItemActions.test.ts
git commit -m "feat(comment-filter): add pause and resume playback controls"
```

## Task 3: 문장 단위 재개 위치 계산

**Files:**
- Create: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/PlaybackUtteranceCursor.kt`
- Create: `apps/comment-filter/android/app/src/test/java/com/giholim/commentfilter/PlaybackUtteranceCursorTest.kt`

**Interfaces:**
- Produces: `PlaybackUtteranceCursor.next(itemIndex: Int, utteranceIndex: Int, items: List<List<String>>): PlaybackUtteranceCursorResult`.
- Produces: `PlaybackUtteranceCursorResult.At(itemIndex: Int, utteranceIndex: Int)` and `Completed`.

- [ ] **Step 1: 커서 테스트 작성**

```kotlin
class PlaybackUtteranceCursorTest {
  private val items = listOf(listOf("첫 문장", "둘째 문장"), listOf("다음 글"))

  @Test
  fun `현재 글의 다음 문장으로 이동한다`() {
    assertEquals(
      PlaybackUtteranceCursorResult.At(0, 1),
      PlaybackUtteranceCursor.next(0, 0, items),
    )
  }

  @Test
  fun `현재 글이 끝나면 다음 글의 첫 문장으로 이동한다`() {
    assertEquals(
      PlaybackUtteranceCursorResult.At(1, 0),
      PlaybackUtteranceCursor.next(0, 1, items),
    )
  }

  @Test
  fun `마지막 문장 다음은 완료다`() {
    assertEquals(
      PlaybackUtteranceCursorResult.Completed,
      PlaybackUtteranceCursor.next(1, 0, items),
    )
  }
}
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest --tests com.giholim.commentfilter.PlaybackUtteranceCursorTest`

Expected: FAIL because the cursor class does not exist.

- [ ] **Step 3: 최소 커서 구현**

```kotlin
sealed interface PlaybackUtteranceCursorResult {
  data class At(val itemIndex: Int, val utteranceIndex: Int) : PlaybackUtteranceCursorResult
  data object Completed : PlaybackUtteranceCursorResult
}

object PlaybackUtteranceCursor {
  fun next(itemIndex: Int, utteranceIndex: Int, items: List<List<String>>): PlaybackUtteranceCursorResult {
    val current = items.getOrNull(itemIndex) ?: return PlaybackUtteranceCursorResult.Completed
    if (utteranceIndex + 1 < current.size) {
      return PlaybackUtteranceCursorResult.At(itemIndex, utteranceIndex + 1)
    }
    val nextItemIndex = itemIndex + 1
    return if (nextItemIndex < items.size) {
      PlaybackUtteranceCursorResult.At(nextItemIndex, 0)
    } else {
      PlaybackUtteranceCursorResult.Completed
    }
  }
}
```

- [ ] **Step 4: 커서 테스트 통과 확인**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest --tests com.giholim.commentfilter.PlaybackUtteranceCursorTest`

Expected: PASS.

- [ ] **Step 5: 커밋**

```bash
git add apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/PlaybackUtteranceCursor.kt apps/comment-filter/android/app/src/test/java/com/giholim/commentfilter/PlaybackUtteranceCursorTest.kt
git commit -m "test(comment-filter): model utterance resume positions"
```

## Task 4: Android TTS 일시정지·재개와 통화 대응

**Files:**
- Modify: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackModule.kt`
- Modify: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackService.kt`

**Interfaces:**
- Consumes: `PlaybackUtteranceCursor.next(...)` from Task 3.
- Consumes: `ACTION_PAUSE`, `ACTION_RESUME` dispatched by `TtsPlaybackModule`.
- Produces: `paused` events with current item id and resume position.

- [ ] **Step 1: NativeModule command test/update 작성**

NativeModule은 다음 메서드를 추가한다. Kotlin은 실제 Android 인텐트 생성 코드이므로 TypeScript 게이트웨이 테스트와 Android compile 검사를 통해 계약을 확인한다.

```kotlin
@ReactMethod
fun pause(promise: Promise) = dispatch(TtsPlaybackService.ACTION_PAUSE, promise)

@ReactMethod
fun resume(promise: Promise) = dispatch(TtsPlaybackService.ACTION_RESUME, promise)
```

- [ ] **Step 2: 현재 서비스 테스트가 새 동작을 잡지 못하는지 확인**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest`

Expected: 기존 테스트는 통과하지만 pause/resume 검증은 아직 없으므로 서비스 구현을 시작할 수 있는 기준선으로 기록한다.

- [ ] **Step 3: 서비스 상태와 발화 단위 재생 구현**

서비스에 다음 상태를 추가한다.

```kotlin
private var isPaused = false
private var pauseRequested = false
private var resumeOnFocusGain = false
private var audioFocusRequest: AudioFocusRequest? = null
```

기존 `speakCurrent()`가 전체 글을 `QUEUE_ADD`로 넣는 방식을 한 문장만 `QUEUE_FLUSH`로 넣도록 변경한다. `onDone`에서 `pauseRequested`가 참이면 다음 위치를 저장하고 `STATE_PAUSED`를 방출한다. 그렇지 않으면 `PlaybackUtteranceCursor.next(...)`로 다음 문장 또는 다음 글을 재생한다. 재개는 현재 저장 위치에서 `speakCurrent()`를 다시 호출한다.

다음 명령을 `onStartCommand`에 연결한다.

```kotlin
ACTION_PAUSE -> requestPause()
ACTION_RESUME -> resumePlayback()
```

`stopPlayback()`만 큐와 자동 재개 플래그를 초기화한다. `pause`는 포그라운드 서비스와 현재 목록을 유지한다.

- [ ] **Step 4: 오디오 포커스 요청·손실·복귀 구현**

재생 시작과 재개 전에 `AudioManager` 포커스를 요청한다. API 26 이상에서는 `AudioFocusRequest`와 `AudioAttributes`를 사용하고, 그 미만에서는 `requestAudioFocus`를 사용한다.

```kotlin
private val audioFocusListener = AudioManager.OnAudioFocusChangeListener { change ->
  handler.post {
    when (change) {
      AudioManager.AUDIOFOCUS_GAIN -> {
        if (resumeOnFocusGain && isPaused) {
          resumeOnFocusGain = false
          resumePlayback()
        }
      }
      AudioManager.AUDIOFOCUS_LOSS,
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
      AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> pauseForFocusLoss()
    }
  }
}
```

`pauseForFocusLoss()`는 현재 문장을 즉시 `TextToSpeech.stop()`하고 `resumeOnFocusGain = true`로 설정한다. 사용자가 직접 `requestPause()`한 경우에는 `resumeOnFocusGain = false`로 유지한다. `onDestroy`와 완전 중지에서 포커스를 반납한다.

- [ ] **Step 5: 알림 액션을 상태에 맞게 변경**

`buildNotification`에 재생 중에는 `일시정지`·`ACTION_PAUSE`, 일시정지 중에는 `재생`·`ACTION_RESUME`을 추가하고 이전·중지·다음 액션은 유지한다. 일시정지 상태에서도 foreground notification을 유지한다.

- [ ] **Step 6: Android 단위 테스트와 컴파일 통과 확인**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest :app:compileDebugKotlin`

Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 7: 커밋**

```bash
git add apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackModule.kt apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackService.kt
git commit -m "feat(comment-filter): pause TTS around interruptions"
```

## Task 5: React Native 화면 상태 연결

**Files:**
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx`
- Modify: `apps/comment-filter/src/interfaces/reader/components/ReaderMiniPlayer.tsx`

**Interfaces:**
- Consumes: gateway `pause`, `resume`, and `paused` event from Task 2.
- Consumes: header layout behavior from Task 1.
- Produces: `isReadingPost` stays true for both `playing` and `paused`; `isPlaybackPaused` controls the toggle label and command.

- [ ] **Step 1: 화면 상태 회귀 테스트를 먼저 추가**

화면을 직접 렌더링하지 않는 현재 테스트 스타일에 맞춰 `ReaderWebViewScreen.test.ts`를 추가하고 소스 계약을 검증한다.

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/interfaces/reader/screens/ReaderWebViewScreen.tsx', 'utf8');

describe('ReaderWebViewScreen playback recovery', () => {
  it('paused 세션을 재생 세션으로 유지하고 resume 명령을 연결한다', () => {
    expect(source).toContain("event.state === 'playing' || event.state === 'paused'");
    expect(source).toContain('ttsGatewayRef.current.resume()');
    expect(source).toContain('isPlaybackPaused');
  });
});
```

- [ ] **Step 2: 테스트가 실패하는지 확인**

Run: `pnpm --filter comment-filter exec vitest run src/interfaces/reader/screens/ReaderWebViewScreen.test.ts`

Expected: FAIL because the screen has no `isPlaybackPaused` or resume path.

- [ ] **Step 3: 재생 세션과 일시정지 상태 분리**

다음 상태를 추가한다.

```tsx
const [isReadingPost, setIsReadingPost] = React.useState(false);
const [isPlaybackPaused, setIsPlaybackPaused] = React.useState(false);
```

네이티브 이벤트에서 `playing`이면 두 번째 상태를 `false`, `paused`이면 `isReadingPost=true`와 `isPlaybackPaused=true`, `stopped`/`error`이면 두 상태를 모두 `false`로 만든다. 목록 위치 동기화는 기존 `syncPlaybackPosition`을 유지한다.

- [ ] **Step 4: 토글 동작 연결**

```tsx
const handleMiniPlayerToggle = React.useCallback(() => {
  if (isPlaybackPaused) {
    void ttsGatewayRef.current.resume().catch(() => Alert.alert('낭독 오류', '낭독을 재개하지 못했어요.'));
    return;
  }
  if (isReadingPost) {
    void ttsGatewayRef.current.pause().catch(() => Alert.alert('낭독 오류', '낭독을 일시정지하지 못했어요.'));
    return;
  }
  const currentIndex = readingListRef.current.currentIndex >= 0 ? readingListRef.current.currentIndex : 0;
  handleReadListItem(currentIndex);
}, [handleReadListItem, isPlaybackPaused, isReadingPost]);
```

상세 화면의 플로팅 버튼은 기존 `stopSpeechPlayback` 의미를 유지한다. 목록 삭제·전체 삭제도 완전 중지를 유지한다. `ReaderMiniPlayer`에는 `isPaused={isPlaybackPaused}`를 전달한다.

- [ ] **Step 5: 헤더 목록 버튼이 재생 여부와 무관하게 표시되는지 확인**

`ReaderWebViewScreen`의 기존 `{actionLayout.showHeaderReadingList && ...}`를 유지하되 Task 1에서 항상 `true`가 되도록 하고, 목록 시트 내부의 기존 순서 변경·원문 이동·삭제 동작을 수정하지 않는다.

- [ ] **Step 6: 화면 테스트 및 타입 검사 통과 확인**

Run: `pnpm --filter comment-filter exec vitest run src/interfaces/reader/screens/ReaderWebViewScreen.test.ts src/interfaces/reader/components/ReaderMiniPlayer.test.ts 2>/dev/null || pnpm --filter comment-filter test`

Expected: PASS. Then run `pnpm --filter comment-filter exec tsc --noEmit`; Expected: no TypeScript errors.

- [ ] **Step 7: 커밋**

```bash
git add apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.test.ts apps/comment-filter/src/interfaces/reader/components/ReaderMiniPlayer.tsx
git commit -m "feat(comment-filter): connect interruption-aware playback UI"
```

## Task 6: 전체 검증과 Android 실행

**Files:**
- No new source files; inspect all files changed by Tasks 1–5.

- [ ] **Step 1: 댓글필터 전체 테스트 실행**

Run: `pnpm --filter comment-filter test`

Expected: all Vitest test files pass.

- [ ] **Step 2: TypeScript 검사 실행**

Run: `pnpm --filter comment-filter exec tsc --noEmit`

Expected: exit code 0.

- [ ] **Step 3: Android 단위 테스트와 Kotlin 컴파일 실행**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest :app:compileDebugKotlin`

Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 4: Android 개발 빌드 설치·실행**

Run: `pnpm --filter comment-filter android`

Expected: APK builds, installs on the connected emulator/device, and opens the comment-filter development client.

- [ ] **Step 5: 수동 회귀 시나리오 기록**

확인할 시나리오:

1. 글을 읽는 중 미니 플레이어를 누르면 현재 문장 완료 후 `paused`가 되고, 다시 누르면 다음 문장부터 재생된다.
2. 전화 수신 또는 다른 앱의 오디오 포커스 획득 중 음성이 즉시 멈추고, 통화 종료·포커스 복귀 후 자동 재개된다.
3. 작성자가 없는 글을 저장하고 앱을 재실행해도 `목록 N`에서 글이 남아 있다.
4. 낭독하지 않는 초기 화면에서도 헤더 `목록 N`으로 저장 목록을 열 수 있다.
5. 앱 재실행 시 목록은 복원되지만 낭독은 자동으로 시작되지 않는다.

- [ ] **Step 6: 최종 변경 범위 확인**

Run: `git status --short`

Expected: only the intended comment-filter source/test files and the plan/spec artifacts are attributable to this task; unrelated existing changes remain unstaged and untouched.

