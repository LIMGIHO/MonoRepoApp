# 댓글 필터 재생 제어·목록 복원 설계

## 목표

댓글 필터 앱에서 다음 세 가지 사용성 문제를 해결한다.

1. 낭독 중 즉시 일시정지하고, 현재 발화부터 재개할 수 있게 한다.
2. 작성자가 없는 저장 글도 앱 재실행 후 읽기 목록에서 복원하고, 재생하지 않을 때도 목록을 다시 열 수 있게 한다.
3. 전화 수신 등 다른 앱이 오디오 포커스를 가져가면 낭독을 중단하고, 통화 종료 후 자동으로 재개한다.

대상 플랫폼은 현재 구현과 동일하게 Android이며, 기존 백그라운드 네이티브 TTS 서비스와 AsyncStorage 읽기 목록 구조를 유지한다.

## 범위와 제약

- Android `TextToSpeech` 포그라운드 서비스를 계속 사용한다.
- 클라우드 TTS, 새 서버, 별도 미디어 재생 라이브러리는 추가하지 않는다.
- 사용자가 누른 일시정지는 현재 발화를 즉시 중단하고 현재 발화 인덱스를 유지한다. 재개 시 해당 발화부터 다시 읽는다.
- 전화 수신으로 인한 오디오 포커스 손실은 음성이 겹치지 않도록 즉시 음성을 멈추고 `paused` 상태로 전환한다.
- 사용자가 직접 일시정지한 경우에는 오디오 포커스를 되찾아도 자동 재개하지 않는다.
- 앱 재실행 시 읽기 목록은 복원하지만 낭독은 자동으로 시작하지 않는다.
- 기존 목록 항목의 URL, 본문, 순서, 현재 위치 저장 형식과 기존 필터·로그인·WebView 흐름은 유지한다.
- 루트 작업 트리에 존재하는 다른 앱의 변경 사항은 수정하거나 스테이징하지 않는다.

## 현재 원인

### 목록 복원 실패

`normalizeReadingListState`가 `id`, `url`, `title`, `author`, `content`를 모두 비어 있지 않은 문자열이어야 유효한 항목으로 판단한다. 게시글 작성자를 추출하지 못한 글은 `author: ''`로 저장되므로, 앱을 다시 열 때 복원 과정에서 해당 글이 제거된다.

### 저장 목록 진입 경로 부재

현재 `getReaderActionLayout`은 `showHeaderReadingList`를 항상 `false`로 반환한다. 읽기 중일 때만 미니 플레이어를 통해 목록 시트를 열 수 있어, 재생하지 않는 상태에서 앱을 재실행하면 저장 목록이 있어도 접근할 버튼이 없다.

### 일시정지·전화 수신 미지원

NativeModule과 Android 서비스에는 `start`, `stop`, `next`, `previous`만 있고 일시정지 상태나 재개 명령이 없다. 서비스도 오디오 포커스를 요청하거나 포커스 손실을 처리하지 않으므로 전화 수신 중에도 큐가 계속 읽힐 수 있다.

## 설계

### 1. 읽기 목록 도메인·저장소

`ReadingListItem.author`는 문자열 타입을 유지하되 빈 문자열을 유효한 값으로 취급한다. 복원 검증 기준은 다음과 같다.

- 필수 문자열: `id`, `url`, `title`, `content`
- 선택 문자열: `author` — 없으면 빈 문자열로 정규화
- 숫자 필드: `addedAt`
- `currentIndex`는 복원된 항목 범위 안에 있을 때만 유지하고, 그렇지 않으면 `-1`

기존 저장 키(`@comment-filter/reading-list/v1`)와 JSON 구조는 바꾸지 않는다. 따라서 이미 저장된 `author: ''` 항목도 별도 마이그레이션 없이 다음 실행에서 복원된다.

`getReaderActionLayout`은 모든 페이지에서 `showHeaderReadingList: true`를 반환한다. 화면 헤더의 `목록 N`은 현재 페이지 종류나 재생 상태와 무관하게 읽기 목록 시트를 연다. 목록 시트의 기존 원문 열기(`↗`), 순서 변경, 삭제, 전체 삭제 동작은 유지한다.

### 2. NativeModule 계약

TypeScript 게이트웨이와 Android NativeModule에 다음 명령과 상태를 추가한다.

```ts
type TtsPlaybackState = 'idle' | 'playing' | 'paused' | 'stopped' | 'error';

type AndroidTtsGateway = {
  start(input: { items: TtsPlaybackItem[]; startIndex: number; rate: number }): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  stop(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  append(item: TtsPlaybackItem): Promise<void>;
  reorder(items: TtsPlaybackItem[]): Promise<void>;
  subscribe(listener: (event: TtsPlaybackEvent) => void): () => void;
};
```

`TtsPlaybackEvent.state`에 `paused`를 허용한다. 기존 이벤트 필드인 현재 글 id, 현재 발화 인덱스, 발화 수, 제목은 일시정지 이벤트에서도 전달한다. NativeModule 명령은 각각 Android 서비스의 `ACTION_PAUSE`, `ACTION_RESUME`으로 전달한다.

### 3. Android TTS 서비스 상태와 발화 큐

서비스는 현재 글과 다음 발화를 명확히 재개할 수 있도록 현재 발화 인덱스를 보존한다. 발화는 한 번에 하나씩 서비스가 `QUEUE_FLUSH`로 넣고, `onDone` 이후에만 다음 발화를 넣는 방식으로 관리한다. 이 방식은 일시정지 시 이미 엔진 큐에 쌓인 뒤 문장을 더 읽어 버리는 문제를 막는다.

상태 전이는 다음과 같다.

```text
start → playing
playing --사용자 pause 요청--> 즉시 음성 중단 → paused
paused --resume--> 현재 발화부터 재생 → playing
playing --전화/오디오 포커스 손실--> 즉시 음성 중단 → paused
paused --오디오 포커스 회복--> playing (전화로 인한 pause인 경우만)
playing/paused --stop--> stopped
```

사용자 일시정지의 경우 `TextToSpeech.stop()`을 즉시 호출하고 현재 발화 인덱스를 보존한다. 중단된 발화에서 늦게 도착하는 `onDone` 콜백은 세션 번호로 무시한다. 재개 시 보존한 현재 발화부터 다시 읽는다.

전화 수신 대응은 `AudioManager`의 `AudioFocusRequest`를 사용한다.

- 재생 시작 시 음성 콘텐츠용 오디오 포커스를 요청한다.
- `AUDIOFOCUS_LOSS`, `AUDIOFOCUS_LOSS_TRANSIENT`, `AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK`를 모두 전화·중요 알림으로 간주해 즉시 `TextToSpeech.stop()`하고 `paused`를 방출한다.
- 포커스 손실로 일시정지한 경우에만 `resumeOnFocusGain`을 저장한다.
- `AUDIOFOCUS_GAIN`에서 사용자가 직접 일시정지한 상태가 아니라면 재개한다.
- 서비스가 중지되거나 소멸할 때 오디오 포커스를 반납한다.

서비스는 일시정지 중에도 포그라운드 서비스와 알림을 유지한다. 알림에는 현재 상태에 맞춰 `일시정지` 또는 `재생` 동작을 표시하고, 기존 `이전`, `중지`, `다음` 동작을 유지한다.

### 4. React Native 화면 상태와 조작

`ReaderWebViewScreen`은 재생 세션과 발화 상태를 분리한다.

- `isReadingPost`: `playing` 또는 `paused`인 재생 세션이 존재하는지 나타낸다.
- `isPlaybackPaused`: 현재 세션이 `paused`인지 나타낸다.

Native 이벤트를 받으면 현재 글 id로 읽기 목록의 `currentIndex`를 동기화하고, 목록 상태를 AsyncStorage에 저장한다. `stopped`와 `error`에서는 두 상태를 모두 해제한다. 목록을 복원할 때에는 어떤 재생도 시작하지 않는다.

하단 미니 플레이어의 기존 재생 버튼은 다음처럼 동작한다.

- `playing`이면 `pause`
- `paused`이면 `resume`
- 재생 세션이 없으면 현재 목록 항목부터 `start`

현재 게시글 상세 화면의 플로팅 `중지` 버튼은 기존 의미를 유지해 완전 중지한다. 따라서 일시정지는 미니 플레이어 또는 Android 알림에서 수행하고, 중지는 상세 플로팅 버튼·목록 비우기·알림에서 수행할 수 있다.

### 5. 오류와 경계 조건

- Android가 아니거나 NativeModule이 없으면 기존 게이트웨이 오류 메시지를 유지한다.
- `pause`/`resume` 명령 실패 시 화면 상태를 임의로 바꾸지 않고 낭독 오류를 표시한다.
- 오디오 포커스 손실은 오류가 아니라 일시정지로 처리해 통화 종료 후 재개 가능하게 한다.
- TTS 엔진 초기화·발화 오류는 기존처럼 `error` 이벤트와 서비스 종료로 처리한다.
- 목록에서 현재 재생 중인 글을 삭제하면 기존 순서 동기화 규칙에 따라 재생을 중지한다.
- 빈 목록, 본문이 없는 항목, 잘못된 저장 JSON은 기존 안전한 빈 상태·안내 동작을 유지한다.

## 변경 파일

### TypeScript

- Modify: `apps/comment-filter/src/domain/reader/readingList.ts`
  - 작성자 없는 항목 복원 허용
- Modify: `apps/comment-filter/src/domain/reader/readingList.test.ts`
  - 빈 작성자 복원 규칙 검증
- Modify: `apps/comment-filter/src/application/reader/readerActionLayout.ts`
  - 모든 페이지에서 헤더 목록 버튼 노출
- Modify: `apps/comment-filter/src/application/reader/readerActionLayout.test.ts`
  - 목록 버튼 노출 회귀 검증
- Modify: `apps/comment-filter/src/infrastructure/speech/androidTtsGateway.ts`
  - `paused` 상태, `pause`, `resume` 명령
- Modify: `apps/comment-filter/src/infrastructure/speech/androidTtsGateway.test.ts`
  - pause/resume NativeModule 전달 검증
- Modify: `apps/comment-filter/src/interfaces/reader/components/ReaderMiniPlayer.tsx`
  - 재생 중 일시정지, 일시정지 중 재개 표시
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx`
  - 재생 상태 분리, 이벤트·미니 플레이어 pause/resume 연결, 헤더 목록 접근
- Modify: `apps/comment-filter/src/application/reader/readingListItemActions.ts` 및 테스트
  - 현재 항목의 일시정지/재개 접근성 라벨 보정

### Android

- Modify: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackService.kt`
  - 일시정지·재개 상태, 발화 위치 보존, 오디오 포커스 처리, 알림 동작
- Modify: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/TtsPlaybackModule.kt`
  - pause/resume ReactMethod
- Create: `apps/comment-filter/android/app/src/main/java/com/giholim/commentfilter/PlaybackUtteranceCursor.kt`
  - 현재 발화 완료 후 다음 발화·다음 글·전체 완료 위치 계산
- Create: `apps/comment-filter/android/app/src/test/java/com/giholim/commentfilter/PlaybackUtteranceCursorTest.kt`
  - 발화 경계 일시정지·재개 규칙 검증

## 검증 계획

1. 변경할 각 TypeScript 순수 규칙과 게이트웨이에 실패하는 테스트를 먼저 추가한다.
2. `pnpm --filter comment-filter test`로 실패 원인이 기능 부재인지 확인한다.
3. 최소 구현 후 같은 테스트와 전체 댓글필터 테스트를 통과시킨다.
4. `pnpm --filter comment-filter exec tsc --noEmit`로 타입 검사를 수행한다.
5. Android에서 `./gradlew :app:testDebugUnitTest`와 `./gradlew :app:compileDebugKotlin`을 실행한다.
6. 가능하면 Android 기기에서 다음을 수동 확인한다.
   - 글을 읽는 중 미니 플레이어를 누르면 즉시 멈추고 다시 누르면 현재 문장부터 재생
   - 전화 수신 중 음성이 멈추고 통화 종료 후 자동 재개
   - 글 작성자가 없는 항목을 저장한 뒤 앱을 재실행해도 목록에 남음
   - 재생하지 않는 초기 화면에서도 `목록 N`으로 저장 목록을 열 수 있음
   - 앱 재실행 시 목록은 복원되지만 자동 낭독은 시작되지 않음

## 비범위

- iOS TTS 지원
- 현재 발화 중간의 글자 단위 이어 읽기
- 전화번호 권한을 직접 읽는 별도 통신 상태 감지
- 읽기 목록의 서버 동기화·계정별 공유
- 기존 낭독 텍스트 정규화 규칙 변경
