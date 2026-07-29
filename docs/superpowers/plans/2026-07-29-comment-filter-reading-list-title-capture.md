# 읽기 목록 제목 저장 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `읽기`로 저장되는 항목이 실제 게시글 제목을 표시하도록 한다.

**Architecture:** 웹뷰 본문 추출 메시지에 게시글 제목을 포함한다. 애플리케이션 계층의 순수 함수가 메시지 제목, 이미 표시된 헤더 제목, 기본 제목의 우선순위를 결정하고 화면은 그 결과를 읽기 목록 저장에 사용한다.

**Tech Stack:** TypeScript, React Native WebView, Vitest, Expo

## Global Constraints

- 앱은 Android 16(API 수준 36) 이상을 타겟팅한다.
- 읽기 목록에 이미 있는 URL은 중복 저장하지 않는다.
- 제목을 추출하지 못해도 낭독은 유지하고 마지막 수단으로 `제목 없는 글`을 사용한다.

---

### Task 1: 읽기 목록 제목 우선순위

**Files:**
- Modify: `apps/comment-filter/src/application/reader/readingListPlayback.ts`
- Modify: `apps/comment-filter/src/application/reader/readingListPlayback.test.ts`

**Interfaces:**
- Produces: `resolveReadingListTitle(input: { extractedTitle?: string; headerTitle?: string }): string`
- Consumes: `prepareReadingListPlayback`의 기존 읽기 목록 중복 방지 동작

- [ ] **Step 1: Write the failing test**

```ts
it('본문 추출 제목을 헤더 제목보다 우선한다', () => {
  expect(resolveReadingListTitle({
    extractedTitle: '실제 게시글 제목',
    headerTitle: '이전 헤더 제목',
  })).toBe('실제 게시글 제목');
});

it('추출 제목이 없으면 헤더 제목과 기본값을 차례로 사용한다', () => {
  expect(resolveReadingListTitle({ headerTitle: '헤더 제목' })).toBe('헤더 제목');
  expect(resolveReadingListTitle({})).toBe('제목 없는 글');
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter comment-filter test -- src/application/reader/readingListPlayback.test.ts`

Expected: FAIL because `resolveReadingListTitle` is not exported.

- [ ] **Step 3: Write minimal implementation**

```ts
export function resolveReadingListTitle(input: { extractedTitle?: string; headerTitle?: string }): string {
  return input.extractedTitle?.trim() || input.headerTitle?.trim() || '제목 없는 글';
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm --filter comment-filter test -- src/application/reader/readingListPlayback.test.ts`

Expected: PASS, 4 tests passed.

- [ ] **Step 5: Commit**

```bash
git add apps/comment-filter/src/application/reader/readingListPlayback.ts apps/comment-filter/src/application/reader/readingListPlayback.test.ts
git commit -m "feat(comment-filter): resolve saved article titles"
```

### Task 2: 본문 추출 제목을 저장에 연결

**Files:**
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx:104-344`
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx:809-825`
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx:1388-1448`

**Interfaces:**
- Consumes: `resolveReadingListTitle` from Task 1
- Produces: `POST_CONTENT_TEXT` message payload containing `title: string`

- [ ] **Step 1: Include the title in the extraction message**

```js
function getPostTitle(){
  var meta = document.querySelector('meta[property="og:title"], meta[name="title"]');
  if (meta && meta.content) return normalize(meta.content);
  var node = document.querySelector('.se-title-text, .se_textarea, .post_title, h1, h2');
  return normalize(node && node.textContent ? node.textContent : document.title);
}

window.ReactNativeWebView.postMessage(JSON.stringify({
  type: 'POST_CONTENT_TEXT', text: text, href: location.href, title: getPostTitle(),
}));
```

- [ ] **Step 2: Use the message title when saving before playback**

```ts
const messageTitle = String(msg.title || '');
const playback = prepareCurrentPostPlayback(content, messageUrl, messageTitle);
```

```ts
title: resolveReadingListTitle({ extractedTitle, headerTitle }),
```

- [ ] **Step 3: Run all static checks**

Run: `pnpm --filter comment-filter test && pnpm --filter comment-filter exec tsc --noEmit && git diff --check`

Expected: all Vitest tests pass and TypeScript exits with code 0.

- [ ] **Step 4: Commit**

```bash
git add apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx
git commit -m "fix(comment-filter): capture titles when reading"
```

### Task 3: Android 확인

**Files:**
- No source changes expected.

- [ ] **Step 1: Start the Expo development server and launch the Android app**

Run: `CI=1 pnpm exec expo start --clear --port 8082` from `apps/comment-filter`, then configure emulator port forwarding if needed.

- [ ] **Step 2: Verify saved title**

Open a post with a visible title, press `읽기`, stop playback, then open `목록 N`.

Expected: the saved row displays the visible post title, not `제목 없는 글`.

- [ ] **Step 3: Verify duplicate behavior**

Press `읽기` on the same post again and reopen the list.

Expected: the list count does not increase and the original readable title remains.
