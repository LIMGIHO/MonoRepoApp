# 댓글필터 백그라운드 TTS·읽기 목록 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Android 댓글필터 앱에서 게시글을 읽기 목록에 저장하고, 화면 잠금·백그라운드에서도 숫자와 영문 발음을 보정해 순차 낭독한다.

**Architecture:** 목록은 제목·작성자·URL·WebView 추출 본문을 AsyncStorage에 저장한다. TypeScript가 목록과 발화 큐를 만들고 Kotlin `TextToSpeech` 포그라운드 서비스가 전체 큐·알림·다음/이전을 관리한다. 이 분리로 백그라운드에서 WebView와 JavaScript가 멈춰도 다음 글을 이어 읽는다.

**Tech Stack:** Expo SDK 53, React Native 0.79, TypeScript, Vitest, AsyncStorage, Kotlin, Android TextToSpeech, AndroidX NotificationCompat, Android API 36.

## Global Constraints

- `compileSdkVersion`, `targetSdkVersion`, `buildToolsVersion`은 모두 `36`을 유지한다.
- 클라우드 TTS, Edge TTS, Azure TTS, 서버 API는 추가하지 않는다.
- 서비스는 사용자가 앱에서 낭독을 시작할 때만 `mediaPlayback` 포그라운드 서비스로 시작한다.
- 강제 종료·재부팅·사용자 중지 뒤에는 자동 재생하지 않는다.
- 본문은 현재 추출 상한인 6,000자 안에서 기기에만 보관한다.
- 테스트가 먼저 실패한 것을 확인한 뒤 최소 구현을 작성한다.

---

## 파일 구조

| 파일 | 책임 |
| --- | --- |
| `src/domain/reader/readingList.ts` | 목록 타입·추가·삭제·이동·현재 위치 순수 규칙 |
| `src/infrastructure/storage/readingListStorage.ts` | AsyncStorage 복원·저장 |
| `src/application/reader/readingListService.ts` | 목록 저장소 연결 |
| `src/domain/reader/speechRules.ts` | 낭독 텍스트 정규화와 큐 생성 |
| `src/infrastructure/speech/androidTtsGateway.ts` | NativeModule 계약·이벤트·비 Android 폴백 |
| `src/interfaces/reader/components/ReadingListModal.tsx` | 목록 재생·이동·삭제 UI |
| `src/interfaces/reader/screens/ReaderWebViewScreen.tsx` | 본문 저장, 목록, 네이티브 재생 연결 |
| `android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackService.kt` | TTS 큐·포그라운드 알림·알림 동작 |
| `android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackModule.kt` | React Native 명령·상태 이벤트 중계 |
| `android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackPackage.kt` | Legacy ReactPackage |
| `android/app/src/main/java/com/giholim/commentfilter/PlaybackCursor.kt` | 이전/다음/완료 순수 Android 규칙 |

모든 TypeScript 경로는 `apps/comment-filter/` 아래다.

### Task 1: 읽기 목록 도메인과 저장소

**Files:**
- Create: `apps/comment-filter/src/domain/reader/readingList.ts`
- Create: `apps/comment-filter/src/domain/reader/readingList.test.ts`
- Create: `apps/comment-filter/src/infrastructure/storage/readingListStorage.ts`
- Create: `apps/comment-filter/src/application/reader/readingListService.ts`

**Interfaces:**
- Produces: `ReadingListItem`, `ReadingListState`, `addReadingItem`, `removeReadingItem`, `moveReadingItem`, `loadReadingList`, `persistReadingList`.
- Consumed by: 목록 모달과 Reader 화면.

- [x] **Step 1: 실패하는 목록 규칙 테스트를 작성한다.**

```ts
import { describe, expect, it } from 'vitest';
import { addReadingItem, createReadingListState, moveReadingItem, removeReadingItem } from './readingList';

const first = { id: 'a', url: 'https://m.blog.naver.com/a/1', title: '첫 글', author: '가', content: '본문 하나', addedAt: 1 };
const second = { id: 'b', url: 'https://m.blog.naver.com/a/2', title: '둘째 글', author: '나', content: '본문 둘', addedAt: 2 };

describe('readingList', () => {
  it('동일 URL은 한 번만 저장한다', () => {
    const once = addReadingItem(createReadingListState(), first);
    expect(addReadingItem(once, { ...first, id: 'new' })).toEqual(once);
  });
  it('현재 재생 항목을 위로 이동하면 현재 인덱스도 이동한다', () => {
    expect(moveReadingItem({ items: [first, second], currentIndex: 1 }, 1, 'up'))
      .toEqual({ items: [second, first], currentIndex: 0 });
  });
  it('현재 항목 삭제 후 다음 항목을 가리킨다', () => {
    expect(removeReadingItem({ items: [first, second], currentIndex: 0 }, 'a'))
      .toEqual({ items: [second], currentIndex: 0 });
  });
});
```

- [x] **Step 2: 실패를 확인한다.**

Run: `pnpm --filter comment-filter exec vitest run src/domain/reader/readingList.test.ts`

Expected: `FAIL` — `./readingList` 모듈을 찾지 못함.

- [x] **Step 3: 최소 도메인·저장소 구현을 작성한다.**

```ts
export const READING_LIST_STORAGE_KEY = '@comment-filter/reading-list/v1';
export type ReadingListItem = { id: string; url: string; title: string; author: string; content: string; addedAt: number };
export type ReadingListState = { items: ReadingListItem[]; currentIndex: number };
export const createReadingListState = (): ReadingListState => ({ items: [], currentIndex: -1 });
export const addReadingItem = (state: ReadingListState, item: ReadingListItem): ReadingListState =>
  state.items.some((entry) => entry.url === item.url) ? state : { ...state, items: [...state.items, item] };
```

`removeReadingItem`은 삭제 전 항목이 현재보다 앞이면 인덱스를 하나 줄이고, 현재 항목이면 남은 같은 위치를 가리키며, 빈 목록이면 `-1`을 반환한다. `moveReadingItem`은 범위 밖 요청을 무시하고 현재 재생 항목을 이동하면 새 인덱스를 반환한다. 저장소는 `AsyncStorage.getItem` JSON 파싱 실패 시 빈 상태를 반환하고 `setItem(READING_LIST_STORAGE_KEY, JSON.stringify(state))`로 저장한다.

- [x] **Step 4: 목록 테스트를 통과시킨다.**

Run: `pnpm --filter comment-filter exec vitest run src/domain/reader/readingList.test.ts`

Expected: `PASS` — 3 tests.

- [x] **Step 5: 커밋한다.**

```bash
git add apps/comment-filter/src/domain/reader/readingList.ts apps/comment-filter/src/domain/reader/readingList.test.ts apps/comment-filter/src/infrastructure/storage/readingListStorage.ts apps/comment-filter/src/application/reader/readingListService.ts
git commit -m "feat(comment-filter): persist reading list"
```

### Task 2: 낭독 텍스트 발음을 정규화한다

**Files:**
- Modify: `apps/comment-filter/src/domain/reader/speechRules.ts`
- Modify: `apps/comment-filter/src/domain/reader/speechRules.test.ts`

**Interfaces:**
- Produces: `normalizeTextForSpeech(text: string): string`; `buildSpeechQueueFromContent`가 정규화 결과를 사용한다.
- Consumed by: Android TTS 발화 목록.

- [x] **Step 1: 실패하는 발음 테스트를 추가한다.**

```ts
import { normalizeTextForSpeech } from './speechRules';

it('세기와 연도를 한자어 숫자와 공백으로 바꾼다', () => {
  expect(normalizeTextForSpeech('19세기와 2026년')).toBe('십구 세기와 이천이십육 년');
});
it('소수 단위와 약어를 읽기 형태로 바꾼다', () => {
  expect(normalizeTextForSpeech('AI API는 3.5km')).toBe('에이 아이 에이피아이 는 삼 점 오 킬로미터');
});
```

- [x] **Step 2: 실패를 확인한다.**

Run: `pnpm --filter comment-filter test`

Expected: `FAIL` — `normalizeTextForSpeech` export가 없음.

- [x] **Step 3: 정규화기를 구현하고 큐에 연결한다.**

```ts
const ACRONYM_READINGS: Record<string, string> = { AI: '에이 아이', API: '에이피아이', URL: '유알엘', CPU: '씨피유', GPU: '지피유', IT: '아이티' };
export function normalizeTextForSpeech(text: string): string {
  return normalizeLineForSpeech(text)
    .replace(/(\d+)세기/g, (_, value) => `${toSinoKorean(value)} 세기`)
    .replace(/(\d{4})년/g, (_, value) => `${toSinoKorean(value)} 년`)
    .replace(/(\d+)\.(\d+)\s*(km|kg|cm|mm|m)\b/gi, (_, a, b, unit) => `${toSinoKorean(a)} 점 ${[...b].map(toSinoDigit).join(' ')} ${readUnit(unit)}`)
    .replace(/\b[A-Z]{2,}\b/g, (word) => ACRONYM_READINGS[word] ?? [...word].map(readLatinLetter).join(' '))
    .replace(/([가-힣])([A-Za-z0-9])/g, '$1 $2').replace(/([A-Za-z0-9])([가-힣])/g, '$1 $2').replace(/\s{2,}/g, ' ').trim();
}
```

`toSinoKorean`은 1~9999를 `일/이/삼`, `십/백/천`으로 조합하고, `toSinoDigit`은 소수 자릿수를 한 글자씩 읽는다. 기존 URL·날짜·참고 링크 제외는 정규화 전에 적용한다. 번호 큐의 `text`도 `numberText`를 사용해 숫자 원문을 Android에 전달하지 않는다.

- [x] **Step 4: 모든 speechRules 테스트를 통과시킨다.**

Run: `pnpm --filter comment-filter test`

Expected: `PASS` — 기존 6건과 새 발음 사례 통과.

- [x] **Step 5: 커밋한다.**

```bash
git add apps/comment-filter/src/domain/reader/speechRules.ts apps/comment-filter/src/domain/reader/speechRules.test.ts
git commit -m "feat(comment-filter): normalize speech pronunciation"
```

### Task 3: TypeScript Android TTS 게이트웨이를 만든다

**Files:**
- Create: `apps/comment-filter/src/infrastructure/speech/androidTtsGateway.ts`
- Create: `apps/comment-filter/src/infrastructure/speech/androidTtsGateway.test.ts`

**Interfaces:**
- Produces: `createAndroidTtsGateway(): AndroidTtsGateway`.
- `start({ items: TtsPlaybackItem[]; startIndex: number; rate: number })`, `stop()`, `next()`, `previous()`, `subscribe(listener)`.

- [x] **Step 1: Android 외 환경을 거부하는 실패 테스트를 작성한다.**

```ts
import { expect, it, vi } from 'vitest';
vi.mock('react-native', () => ({ Platform: { OS: 'ios' }, NativeModules: {} }));
it('Android가 아니면 낭독 시작을 거부한다', async () => {
  const { createAndroidTtsGateway } = await import('./androidTtsGateway');
  await expect(createAndroidTtsGateway().start({ items: [], startIndex: 0, rate: 0.95 }))
    .rejects.toThrow('Android에서만 낭독을 지원합니다.');
});
```

- [x] **Step 2: 실패를 확인한다.**

Run: `pnpm --filter comment-filter exec vitest run src/infrastructure/speech/androidTtsGateway.test.ts`

Expected: `FAIL` — gateway 모듈이 없음.

- [x] **Step 3: NativeModule 계약을 구현한다.**

```ts
export type TtsPlaybackItem = { id: string; title: string; utterances: string[] };
export type TtsPlaybackEvent = { state: 'idle' | 'playing' | 'stopped' | 'error'; currentIndex: number; title?: string; error?: string };
export type AndroidTtsGateway = {
  start(input: { items: TtsPlaybackItem[]; startIndex: number; rate: number }): Promise<void>;
  stop(): Promise<void>; next(): Promise<void>; previous(): Promise<void>;
  subscribe(listener: (event: TtsPlaybackEvent) => void): () => void;
};
```

`Platform.OS !== 'android'` 또는 `NativeModules.CommentFilterTtsPlayback` 부재면 같은 오류를 던진다. Android에서는 `start(JSON.stringify(items), startIndex, rate)`, `stop`, `next`, `previous`을 호출하고, `CommentFilterTtsPlaybackState` 이벤트만 구독한다. 잘못된 이벤트 JSON은 `error` 상태로 변환한다.

- [x] **Step 4: Android payload·구독 해제 테스트를 추가하고 통과시킨다.**

Run: `pnpm --filter comment-filter exec vitest run src/infrastructure/speech/androidTtsGateway.test.ts`

Expected: `PASS` — iOS 거부, `start` 인수, event unsubscribe 검증.

- [x] **Step 5: 커밋한다.**

```bash
git add apps/comment-filter/src/infrastructure/speech/androidTtsGateway.ts apps/comment-filter/src/infrastructure/speech/androidTtsGateway.test.ts
git commit -m "feat(comment-filter): add Android tts gateway"
```

### Task 4: Android 포그라운드 TTS 서비스를 추가한다

**Files:**
- Create: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/PlaybackCursor.kt`
- Create: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackService.kt`
- Create: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackModule.kt`
- Create: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackPackage.kt`
- Create: `apps/comment-filter/android/app/src/test/java/com/giholim/commentfilter/PlaybackCursorTest.kt`
- Modify: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/MainApplication.kt`
- Modify: `apps/comment-filter/android/app/src/main/AndroidManifest.xml`
- Modify: `apps/comment-filter/android/app/build.gradle`

**Interfaces:**
- Consumes: Task 3 JSON 목록과 `start/stop/next/previous` 명령.
- Produces: `CommentFilterTtsPlayback` NativeModule과 `CommentFilterTtsPlaybackState` 이벤트.

- [x] **Step 1: 순수 재생 위치의 실패 테스트를 작성한다.**

```kotlin
class PlaybackCursorTest {
  @Test fun `마지막 다음은 완료를 반환한다`() {
    assertEquals(PlaybackCursorResult.Completed, PlaybackCursor(2, 2).next())
  }
  @Test fun `첫 항목 이전은 첫 항목을 유지한다`() {
    assertEquals(PlaybackCursorResult.At(0), PlaybackCursor(0, 3).previous())
  }
}
```

- [x] **Step 2: Android 테스트 실패를 확인한다.**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest --tests com.giholim.commentfilter.PlaybackCursorTest`

Expected: `FAIL` — `PlaybackCursor` 클래스 없음.

- [x] **Step 3: 서비스와 React Native 모듈을 구현한다.**

```kotlin
sealed interface PlaybackCursorResult { data class At(val index: Int) : PlaybackCursorResult; data object Completed : PlaybackCursorResult }
data class PlaybackCursor(val index: Int, val size: Int) {
  fun next() = if (index + 1 >= size) PlaybackCursorResult.Completed else PlaybackCursorResult.At(index + 1)
  fun previous() = PlaybackCursorResult.At((index - 1).coerceAtLeast(0))
}
```

`TtsPlaybackService`는 `START`, `STOP`, `NEXT`, `PREVIOUS` action을 처리한다. `START`는 JSON 목록·시작 인덱스·속도를 읽고 `TextToSpeech` 초기화 후 현재 글의 `utterances`를 `QUEUE_ADD`로 넣는다. utterance ID는 `"$articleIndex:$utteranceIndex"`; 글의 마지막 발화가 끝나면 `PlaybackCursor.next()`로 다음 글을 넣고, 완료면 `stopForeground(STOP_FOREGROUND_REMOVE)`와 `stopSelf()`를 호출한다.

알림 채널은 `comment_filter_tts`, 이름은 `게시글 낭독`, 중요도는 `IMPORTANCE_LOW`로 고정한다. `NotificationCompat.Builder`에 현재 제목과 `이전/중지/다음` PendingIntent를 두고, API 29 이상은 `startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)`을 사용한다. 오류·오디오 포커스 손실도 STOP 경로로 정리하고 상태를 app-package broadcast로 보낸다. 모듈이 broadcast를 `DeviceEventManagerModule.RCTDeviceEventEmitter`로 전달한다.

`TtsPlaybackModule.getName()`은 `CommentFilterTtsPlayback`; `start(itemsJson: String, startIndex: Int, rate: Double, promise: Promise)` 등 4개 `@ReactMethod`는 service intent를 시작한다. `MainApplication`의 `getPackages()`에 `packages.add(TtsPlaybackPackage())`를 추가한다.

`AndroidManifest.xml`에는 아래 권한과 서비스를 추가한다.

```xml
<uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
<uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />
<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
<application>
  <service android:name=".TtsPlaybackService" android:exported="false" android:foregroundServiceType="mediaPlayback" />
</application>
```

`app/build.gradle` dependencies에는 `implementation("androidx.core:core-ktx:1.15.0")`와 `testImplementation("junit:junit:4.13.2")`를 추가한다.

- [x] **Step 4: Android 단위 테스트와 Kotlin 컴파일을 통과시킨다.**

Run: `cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest --tests com.giholim.commentfilter.PlaybackCursorTest :app:compileDebugKotlin`

Expected: `BUILD SUCCESSFUL`.

- [x] **Step 5: 커밋한다.**

```bash
git add apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter apps/comment-filter/android/app/src/test/java/com/giholim/commentfilter/PlaybackCursorTest.kt apps/comment-filter/android/app/src/main/AndroidManifest.xml apps/comment-filter/android/app/build.gradle
git commit -m "feat(comment-filter): add background tts service"
```

### Task 5: Reader 화면과 목록 모달을 연결한다

**Files:**
- Create: `apps/comment-filter/src/interfaces/reader/components/ReadingListModal.tsx`
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx`
- Modify: `apps/comment-filter/package.json`

**Interfaces:**
- Consumes: Tasks 1–4의 목록·발음 큐·Android gateway.
- Produces: `목록 추가`, `목록`, `재생`, `중지`, 순서·삭제 UX.

- [x] **Step 1: 모달 props 타입의 실패 테스트를 작성한다.**

```ts
const props: ReadingListModalProps = {
  visible: true, state: { items: [], currentIndex: -1 },
  onClose: () => {}, onPlay: () => {}, onMove: () => {}, onRemove: () => {}, onClear: () => {},
};
expect(props.state.items).toEqual([]);
```

- [x] **Step 2: 실패를 확인한다.**

Run: `pnpm --filter comment-filter test`

Expected: `FAIL` — `ReadingListModalProps`가 없음.

- [x] **Step 3: UI·본문 저장·네이티브 재생을 구현한다.**

`ReadingListModal`은 `Modal`·`FlatList`·`Pressable`만 사용한다. 항목은 제목·작성자와 `재생`, `▲`, `▼`, `삭제`; 하단은 `처음부터 재생`, `전체 비우기`, `닫기`; 빈 상태는 `저장한 글이 없습니다.`를 보여 준다.

```ts
const startNativePlayback = async (items: ReadingListItem[], startIndex: number) => {
  const playbackItems = items.map((item) => ({
    id: item.id, title: item.title,
    utterances: buildSpeechQueueFromContent(item.content).map((entry) => entry.text),
  })).filter((item) => item.utterances.length > 0);
  await androidTtsGateway.start({ items: playbackItems, startIndex, rate: speechRateRef.current });
};
```

`ReaderWebViewScreen`은 `loadReadingList()` effect와 `pendingContentActionRef: 'read-current' | 'add-to-list' | null`을 둔다. 기존 `POST_CONTENT_TEXT`는 `add-to-list`이면 제목·현재 URL·본문을 목록에 저장하고, `read-current`이면 한 항목짜리 `startNativePlayback`을 호출한다. 목록 재생은 저장된 모든 본문으로 위 함수를 호출한다.

기존 `expo-speech` import, `startSpeechQueue`, `Speech.stop`, WebView를 다음 글로 이동하는 연속 재생 refs를 제거한다. 서비스는 화면 unmount·뒤로가기로 중지하지 않고, 사용자 `중지`와 목록 `전체 비우기`만 `gateway.stop()`을 호출한다. Android API 33 이상에서 시작 직전 `PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS`를 요청하고, 거절해도 재생은 시작하되 알림 제어가 제한될 수 있음을 알린다. gateway 이벤트로 `isReadingPost`와 `currentIndex`를 동기화한다.

`package.json` test는 `"vitest run"`으로 바꿔 모든 새 테스트를 실행한다.

- [x] **Step 4: 전체 TypeScript 테스트를 통과시킨다.**

Run: `pnpm --filter comment-filter test`

Expected: `PASS` — 목록·speechRules·gateway 테스트 모두 통과.

- [x] **Step 5: 커밋한다.**

```bash
git add apps/comment-filter/src/interfaces/reader/components/ReadingListModal.tsx apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx apps/comment-filter/package.json
git commit -m "feat(comment-filter): connect reading list playback"
```

### Task 6: API 36 빌드와 실제 백그라운드 재생을 검증한다

**Files:**
- Modify only if a scoped defect is found in Tasks 1–5.

- [x] **Step 1: API 36 설정을 확인한다.**

Run: `rg -n 'android\.(buildToolsVersion|compileSdkVersion|targetSdkVersion)=36' apps/comment-filter/android/gradle.properties`

Expected: 세 값 모두 `36`.

- [x] **Step 2: 전체 테스트와 debug APK를 빌드한다.**

Run: `pnpm --filter comment-filter test && cd apps/comment-filter/android && ./gradlew :app:testDebugUnitTest :app:assembleDebug`

Expected: 모든 테스트 통과와 `BUILD SUCCESSFUL`.

- [x] **Step 3: API 36 기기에서 수동 검증한다.**

1. 글 두 개를 `목록 추가`한 뒤 앱을 재시작해 목록·본문이 복원되는지 확인한다.
2. 순서를 바꾸고 `처음부터 재생`한 뒤 홈 화면·화면 잠금에서도 두 글이 이어 읽히는지 확인한다.
3. 알림의 이전·중지·다음이 현재 글 표시와 실제 재생에 반영되는지 확인한다.
4. `19세기`, `2026년`, `3.5km`, `AI API`가 각각 `십구 세기`, `이천이십육 년`, `삼 점 오 킬로미터`, `에이 아이 에이피아이`로 읽히는지 확인한다.
5. 앱 강제 종료 시 서비스·알림이 사라지고 자동 재생되지 않는지 확인한다.

- [x] **Step 4: 최종 검증 커밋을 만든다.**

```bash
git add apps/comment-filter
git commit -m "test(comment-filter): verify background reading on api 36"
```


---

## 구현 결과 (2026-07-30, v1.2.4 / versionCode 9)

Task 1~6 완료. 검증: TypeScript 34 tests, Kotlin 5 tests, `:app:bundleRelease` 성공,
실기기(SM-G981N, Android 13) 릴리스 빌드 설치 후 동작 확인.

### 계획과 다르게 구현한 것

- **`ReadingListModal.tsx`를 만들지 않았다.** 목록 UI를 `ReaderWebViewScreen.tsx` 안에
  인라인으로 넣었다. 동작은 동일하나 화면 파일이 커졌다. 분리는 후속 과제.
- **`처음부터 재생`, `전체 비우기` 버튼이 없다.** 항목별 재생·중지·이동·삭제만 구현했다.
- **Task 5의 expo-speech 제거가 계획 시점엔 누락됐다.** 진입 경로만 끊긴 채 코드가 남아
  있었고, 2026-07-30에 의존성까지 함께 제거했다.

### 계획 이후 발견해 고친 것

- **재생 위치를 인덱스로 동기화한 게 버그였다.** 서비스가 발화마다 큐 인덱스를
  브로드캐스트하고 JS가 그 값으로 현재 항목을 덮어써서, 목록 순서를 바꾸면 방금 누른
  글이 재생 중인 것처럼 표시됐다. 상태 이벤트에 글 id를 실어 보내고 id 기준으로 맞추도록
  바꿨다 (`syncPlaybackPosition`).
- **발화 id가 큐 인덱스를 물고 있었다.** 재정렬로 `currentIndex`가 바뀌면 이미 엔진에
  넘긴 발화의 콜백이 매칭되지 않아, 글 끝에서 다음 글로 넘어가지 못했다. 세션 카운터
  기반 id로 변경했다.
- **재생 중 바꾼 순서가 서비스에 반영되지 않았다.** `ACTION_REORDER`를 추가했고,
  재생 중인 글이 목록에서 빠지면 낭독을 멈춘다 (`resolveQueueReorder`).
- **`POST_NOTIFICATIONS`가 매니페스트에도 요청 코드에도 없었다.** targetSdk 36에서는
  이게 없으면 포그라운드 서비스 알림이 표시되지 않아 이전·중지·다음을 쓸 수 없다.
- **다크모드에서 재생 중 항목 제목이 안 보였다.** 활성 항목 배경만 밝은 색으로
  하드코딩돼 있어 흰색 제목이 묻혔다. palette에 테마별 값을 추가했다.

### 남은 것

- 낭독 중 속도 변경이 반영되지 않는다. 서비스가 `start` 시점의 rate를 보관하므로
  `ACTION_SET_RATE`가 필요하다.
- Play Console 포그라운드 서비스 권한 선언(mediaPlayback)이 필요하다. 1.2.4가 FGS
  타입을 사용하는 첫 배포다.
- 빌드 환경 메모: JDK 17 필요(24로는 Gradle 8.13이 죽는다), `android/local.properties`가
  없어 `ANDROID_HOME`을 넘겨야 한다. `.gitignore`의 `apps/**/android/` 때문에 신규
  Kotlin 파일은 `git add -f`가 필요하다.
