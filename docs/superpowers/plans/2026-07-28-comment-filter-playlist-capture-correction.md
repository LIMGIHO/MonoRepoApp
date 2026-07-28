# 읽기 목록 담기 흐름 정정 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 게시글 목록에서 글을 골라 읽기 목록에 담고, 상세 화면의 즉시 읽기는 읽기 목록을 바꾸지 않게 한다.

**Architecture:** `ReaderWebViewScreen`은 목록 화면에서 기존 `POST_PLAYLIST_EXTRACT_IIFE` 결과를 선택 모달에 표시한다. 선택한 글은 WebView로 잠시 열어 본문을 추출·저장한 후 원래 목록 URL로 돌아간다. 상세 화면에서는 담기와 즉시 읽기 요청을 구분하며, Android TTS 서비스에는 즉시 읽기용 단일 항목 또는 저장된 목록 항목만 전달한다.

**Tech Stack:** React Native, WebView JavaScript bridge, TypeScript, Vitest, AsyncStorage, Android TextToSpeech.

## Global Constraints

- 게시글 목록에서 담기는 음성 재생을 시작하지 않는다.
- 상세의 즉시 읽기는 AsyncStorage 읽기 목록을 변경하지 않는다.
- 목록에 저장되는 항목은 본문까지 확보한 뒤 저장해 백그라운드 순차 재생을 유지한다.
- 기존 `compileSdkVersion`, `targetSdkVersion` 36을 유지한다.
- 테스트가 먼저 실패한 것을 확인한 뒤 최소 구현을 작성한다.

---

### Task 1: 즉시 읽기와 목록 재생 입력을 분리한다

**Files:**

- Create: `apps/comment-filter/src/application/reader/playbackItems.ts`
- Create: `apps/comment-filter/src/application/reader/playbackItems.test.ts`
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx`

**Interfaces:**

- Produces: `buildSinglePlaybackItem(input: { id: string; title: string; content: string }): TtsPlaybackItem | null`.
- Consumes: `buildSpeechQueueFromContent` and `TtsPlaybackItem`.

- [ ] **Step 1: Write the failing test.**

```ts
import { describe, expect, it } from 'vitest';
import { buildSinglePlaybackItem } from './playbackItems';

describe('buildSinglePlaybackItem', () => {
  it('본문을 네이티브 단일 글 낭독 항목으로 만든다', () => {
    expect(buildSinglePlaybackItem({ id: 'post-1', title: '첫 글', content: '19세기 AI' })).toMatchObject({
      id: 'post-1', title: '첫 글', utterances: ['십구 세기 에이 아이'],
    });
  });
  it('낭독할 본문이 없으면 null을 반환한다', () => {
    expect(buildSinglePlaybackItem({ id: 'post-1', title: '첫 글', content: '   ' })).toBeNull();
  });
});
```

- [ ] **Step 2: Verify it fails.**

Run: `pnpm --filter comment-filter exec vitest run src/application/reader/playbackItems.test.ts`

Expected: `FAIL` — `./playbackItems` 모듈을 찾지 못함.

- [ ] **Step 3: Write the minimal implementation.**

```ts
export function buildSinglePlaybackItem(input: { id: string; title: string; content: string }): TtsPlaybackItem | null {
  const utterances = buildSpeechQueueFromContent(input.content).map((part) => part.text);
  return utterances.length ? { id: input.id, title: input.title, utterances } : null;
}
```

`ReaderWebViewScreen`의 상세 `읽기` 요청은 이 함수로 단일 항목만 시작한다. `addReadingItem`과 `persistReadingList`는 상세 `담기` 요청에서만 호출한다.

- [ ] **Step 4: Verify it passes.**

Run: `pnpm --filter comment-filter exec vitest run src/application/reader/playbackItems.test.ts`

Expected: `PASS` — 본문 정규화 단일 항목과 빈 본문 검증.

- [ ] **Step 5: Commit.**

```bash
git add apps/comment-filter/src/application/reader/playbackItems.ts apps/comment-filter/src/application/reader/playbackItems.test.ts apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx
git commit -m "fix(comment-filter): separate direct reading from playlist"
```

### Task 2: 게시글 목록에서 선택해 본문까지 담는다

**Files:**

- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx`

**Interfaces:**

- Consumes: `POST_PLAYLIST_EXTRACT_IIFE`, `PlaylistItem`, `addCurrentPostToReadingList(content, url)`.
- Produces: 목록 선택 모달과 `pendingListCaptureRef`.

- [ ] **Step 1: Record the manual verification scenario.**

```text
1. 게시글 목록에서 헤더 '담기'를 누른다.
2. 현재 화면의 글 제목 선택 모달이 열린다.
3. 제목 하나를 누르면 음성은 재생되지 않고 해당 상세로 이동한다.
4. 본문을 추출해 읽기 목록 수가 하나 증가한 뒤 원래 목록 URL로 돌아온다.
5. 읽기 목록에서 해당 항목을 누르면 저장한 본문으로 재생이 시작된다.
```

- [ ] **Step 2: Implement selection and capture.**

`POST_PLAYLIST` 수신 시 결과를 재생하지 않고 `playlistPickerItems` 상태에 넣는다. 사용자가 항목을 누르면 원래 목록 URL과 선택 항목을 ref에 기록하고 `navigateToUrl(item.url)`을 호출한다. 상세 페이지 `POST_CONTENT_TEXT` 수신 시 해당 본문을 저장하고 `navigateToUrl(originalListUrl)`로 돌아간다. 추출 실패면 오류를 보여 주고 목록 URL로 돌아간다.

- [ ] **Step 3: Split detail and list actions.**

상세 헤더에는 `담기`, `읽기`, `목록 N`을 둔다. 게시글 목록 헤더에는 `담기`, `목록 N`을 둔다. 기존 `연속` 버튼과 목록 화면에서 직접 음성을 시작하는 흐름은 제거한다.

- [ ] **Step 4: Verify TypeScript.**

Run: `pnpm --filter comment-filter test && pnpm --filter comment-filter exec tsc --noEmit`

Expected: `PASS` — 모든 Vitest와 타입 검사 통과.

- [ ] **Step 5: Commit.**

```bash
git add apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx
git commit -m "feat(comment-filter): capture posts from list into playlist"
```

### Task 3: Android API 36 에뮬레이터에서 검증한다

**Files:** 없음

- [ ] **Step 1: Confirm uninstall authority.**

삭제 대상은 `com.giholim.commentfilter` 패키지 하나이며 기존 로그인·로컬 데이터가 지워진다.

- [ ] **Step 2: Reinstall and launch.**

Run: `adb uninstall com.giholim.commentfilter && cd apps/comment-filter/android && ./gradlew :app:installDebug`

Expected: `Success` 및 앱 패키지의 `targetSdk=36`.

- [ ] **Step 3: Verify the flows manually.**

목록 담기는 음성을 시작하지 않고, 즉시 읽기는 목록 개수를 바꾸지 않으며, 목록 재생은 홈 화면과 화면 잠금에서도 알림을 유지해야 한다.

