# 댓글필터 읽기 저장·재생 통합 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 상세의 `읽기`가 글을 목록에 중복 없이 저장한 뒤 재생하고, 별도 담기 버튼을 제거한다.

**Architecture:** 순수 애플리케이션 함수가 새 항목을 추가하거나 기존 항목의 재생 인덱스를 반환한다. 리더 화면은 그 결과를 저장소와 Android TTS 서비스에 전달한다.

**Tech Stack:** TypeScript, React Native, Vitest, Android native TTS service.

## Global Constraints

- Android `targetSdkVersion` 36을 유지한다.
- `읽기`는 목록에 저장한 뒤 재생한다.
- 동일 URL은 중복 저장하지 않는다.
- 상세 하단의 `읽기 목록에 담기` 버튼은 표시하지 않는다.

---

### Task 1: 중복 안전 재생 대상 순수 로직

**Files:**

- Create: `apps/comment-filter/src/application/reader/readingListPlayback.ts`
- Create: `apps/comment-filter/src/application/reader/readingListPlayback.test.ts`

**Interfaces:**

- Produces: `prepareReadingListPlayback(state, item): { state: ReadingListState; index: number; added: boolean }`.
- Consumes: `addReadingItem`, `ReadingListItem`, `ReadingListState`.

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
it('새 글을 저장하고 새 인덱스를 반환한다', () => {
  const result = prepareReadingListPlayback(createReadingListState(), item);
  expect(result).toMatchObject({ index: 0, added: true });
  expect(result.state.items).toHaveLength(1);
});
it('같은 URL은 기존 항목을 반환한다', () => {
  const state = addReadingItem(createReadingListState(), item);
  const result = prepareReadingListPlayback(state, { ...item, content: '새 본문' });
  expect(result).toMatchObject({ index: 0, added: false });
  expect(result.state.items[0].content).toBe(item.content);
});
```

- [ ] **Step 2: 실패 확인**

Run: `pnpm --filter comment-filter exec vitest run src/application/reader/readingListPlayback.test.ts`

Expected: FAIL because the module does not exist.

- [ ] **Step 3: 최소 구현 작성**

```ts
export function prepareReadingListPlayback(state: ReadingListState, item: ReadingListItem) {
  const index = state.items.findIndex((entry) => entry.url === item.url);
  if (index >= 0) return { state, index, added: false };
  const next = addReadingItem(state, item);
  return { state: next, index: next.items.findIndex((entry) => entry.url === item.url), added: true };
}
```

- [ ] **Step 4: 테스트 통과와 커밋**

Run: `pnpm --filter comment-filter exec vitest run src/application/reader/readingListPlayback.test.ts`

Expected: PASS with 2 tests.

```bash
git add apps/comment-filter/src/application/reader/readingListPlayback.ts apps/comment-filter/src/application/reader/readingListPlayback.test.ts
git commit -m "test(comment-filter): prepare reading list playback"
```

### Task 2: 읽기 행동과 UI를 통합

**Files:**

- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx:780-850,1418-1450,1506-1518,1830-1838`
- Delete: `apps/comment-filter/src/interfaces/reader/components/ArticleActionBar.tsx`

**Interfaces:**

- Consumes: `prepareReadingListPlayback`, `startNativeReading`, `updateReadingList`.
- Produces: 목록 저장 후 즉시 재생하는 상세 `읽기`.

- [ ] **Step 1: 기존 저장 글 즉시 재생 구현**

```ts
const existingIndex = readingListRef.current.items.findIndex(
  (item) => item.url === normalizeComparableUrl(currentUrl)
);
if (existingIndex >= 0) {
  void startNativeReading(readingListRef.current, existingIndex);
  return;
}
pendingContentActionRef.current = 'read-from-list';
requestPostContentExtraction();
```

Keep the existing stop branch before this code.

- [ ] **Step 2: 추출한 새 글을 저장 후 재생**

For `pendingAction === 'read-from-list'`, create a `ReadingListItem`, call `prepareReadingListPlayback`, persist with `updateReadingList(result.state)`, then call `startNativeReading(result.state, result.index)`. Preserve existing extraction and TTS failure alerts.

- [ ] **Step 3: 상세 담기 UI 제거**

Delete `ArticleActionBar` import, render block, and component file. Keep header `목록 N` and `필터` unchanged.

- [ ] **Step 4: 검사와 커밋**

Run: `pnpm --filter comment-filter test && pnpm --filter comment-filter exec tsc --noEmit && git diff --check`

Expected: all tests pass and TypeScript has no errors.

```bash
git add apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx apps/comment-filter/src/interfaces/reader/components/ArticleActionBar.tsx
git commit -m "feat(comment-filter): save posts when reading"
```

### Task 3: Android 에뮬레이터 검증

**Files:** none unless a defect is found.

- [ ] **Step 1: Debug 설치**

Run: `cd apps/comment-filter/android && ./gradlew :app:installDebug`

Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 2: 첫 읽기와 중복 읽기 확인**

Open an unlisted post and tap `읽기`; verify `목록 N` increases once and the FAB becomes `중지`. Stop, tap `읽기` again, and verify the count does not increase.

- [ ] **Step 3: 백그라운드 확인**

Lock the emulator during playback and verify `TtsPlaybackService` remains foreground. Stop the test playback before finishing.

## Self-Review

- Spec coverage: Task 1 handles duplicate-safe selection; Task 2 combines saving and reading while removing the button; Task 3 validates the requested UI and foreground TTS.
- Placeholder scan: no deferred implementation markers are present.
- Type consistency: `state`, `index`, and `added` are produced in Task 1 and consumed in Task 2.
