# 댓글필터 리더 행동 배치 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 글 목록을 탐색에 집중시키고 읽기 목록·읽기·담기·필터를 문맥에 맞는 플로팅 및 상세 행동 영역으로 재배치한다.

**Architecture:** URL/페이지 상태를 순수 함수로 해석해 헤더, 플로팅 버튼, 상세 행동 영역의 노출 여부를 결정한다. `ReaderWebViewScreen`은 기존 읽기 목록·TTS·필터 핸들러를 유지하고 새 UI 컴포넌트에 콜백만 전달한다.

**Tech Stack:** Expo 53, React Native 0.79, TypeScript, Vitest, Android native TTS service.

## Global Constraints

- Android `targetSdkVersion` 36을 유지한다.
- 글을 담아도 TTS는 시작하지 않는다.
- 상세의 즉시 읽기는 읽기 목록을 수정하지 않는다.
- 목록 헤더에는 `담기`, `필터`, `요청`을 표시하지 않는다.
- 읽기 목록 저장 형식과 foreground TTS 서비스는 변경하지 않는다.

---

## File Structure

- Create: `apps/comment-filter/src/application/reader/readerActionLayout.ts` — 페이지별 UI 행동 노출 규칙.
- Create: `apps/comment-filter/src/application/reader/readerActionLayout.test.ts` — 규칙 단위 테스트.
- Create: `apps/comment-filter/src/interfaces/reader/components/ReaderFloatingControl.tsx` — 문맥형 플로팅 버튼.
- Create: `apps/comment-filter/src/interfaces/reader/components/ArticleActionBar.tsx` — 상세의 담기·필터 바.
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx` — 화면 조합과 더보기 요청 메뉴.

### Task 1: 행동 배치 규칙을 테스트 가능한 순수 모듈로 분리

**Files:**

- Create: `apps/comment-filter/src/application/reader/readerActionLayout.ts`
- Create: `apps/comment-filter/src/application/reader/readerActionLayout.test.ts`

**Interfaces:**

- Produces: `getReaderActionLayout(input): ReaderActionLayout`
- Consumes: `'post' | 'comment' | 'list' | 'other'` 페이지 종류와 목록 여부

- [ ] **Step 1: 실패하는 테스트 작성**

```ts
import { describe, expect, it } from 'vitest';
import { getReaderActionLayout } from './readerActionLayout';

describe('getReaderActionLayout', () => {
  it('shows search and reading-list FAB only on a post list', () => {
    expect(getReaderActionLayout({ pageKind: 'list', canUsePostListActions: true })).toMatchObject({
      showHeaderSearch: true,
      showFloatingReadingList: true,
      showFloatingRead: false,
      showArticleActions: false,
    });
  });
  it('shows read FAB and article actions only on a post', () => {
    expect(getReaderActionLayout({ pageKind: 'post', canUsePostListActions: false })).toMatchObject({
      showHeaderSearch: false,
      showFloatingReadingList: false,
      showFloatingRead: true,
      showArticleActions: true,
    });
  });
});
```

- [ ] **Step 2: 실패 확인**

Run: `pnpm --filter comment-filter exec vitest run src/application/reader/readerActionLayout.test.ts`

Expected: FAIL because the module does not exist.

- [ ] **Step 3: 최소 구현 작성**

```ts
export type ReaderActionPageKind = 'post' | 'comment' | 'list' | 'other';
export interface ReaderActionLayout {
  showHeaderSearch: boolean;
  showFloatingReadingList: boolean;
  showFloatingRead: boolean;
  showArticleActions: boolean;
  showMoreMenu: boolean;
}
export function getReaderActionLayout(input: { pageKind: ReaderActionPageKind; canUsePostListActions: boolean }): ReaderActionLayout {
  const isPost = input.pageKind === 'post';
  return {
    showHeaderSearch: input.canUsePostListActions,
    showFloatingReadingList: input.canUsePostListActions,
    showFloatingRead: isPost,
    showArticleActions: isPost,
    showMoreMenu: true,
  };
}
```

- [ ] **Step 4: 테스트 통과 확인**

Run: `pnpm --filter comment-filter exec vitest run src/application/reader/readerActionLayout.test.ts`

Expected: PASS with 2 tests.

- [ ] **Step 5: 커밋**

```bash
git add apps/comment-filter/src/application/reader/readerActionLayout.ts apps/comment-filter/src/application/reader/readerActionLayout.test.ts
git commit -m "test(comment-filter): define reader action layout"
```

### Task 2: 플로팅과 상세 행동 컴포넌트 추가

**Files:**

- Create: `apps/comment-filter/src/interfaces/reader/components/ReaderFloatingControl.tsx`
- Create: `apps/comment-filter/src/interfaces/reader/components/ArticleActionBar.tsx`

**Interfaces:**

- `ReaderFloatingControl` consumes `mode`, `itemCount`, `isReading`, `onPress` and owns only presentation.
- `ArticleActionBar` consumes `onAddToReadingList`, `onOpenFilter`, `activeFilterCount` and owns only presentation.

- [ ] **Step 1: 플로팅 버튼 구현**

```tsx
export default function ReaderFloatingControl({ mode, itemCount = 0, isReading = false, onPress }: Props) {
  const label = mode === 'reading-list' ? `목록 ${itemCount}` : isReading ? '중지' : '읽기';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.fab}><Text style={styles.label}>{label}</Text></Pressable>;
}
```

Define `styles.fab` with absolute position, `right: 20`, `bottom: 28`, 48px minimum height, 24px radius, a dark background, and elevation. Use white semibold text.

- [ ] **Step 2: 상세 행동 바 구현**

```tsx
export default function ArticleActionBar({ onAddToReadingList, onOpenFilter, activeFilterCount }: Props) {
  return <View style={styles.container}>
    <Pressable accessibilityLabel="읽기 목록에 담기" onPress={onAddToReadingList} style={styles.secondary}><Text style={styles.secondaryText}>읽기 목록에 담기</Text></Pressable>
    <Pressable accessibilityLabel="필터" onPress={onOpenFilter} style={styles.primary}><Text style={styles.primaryText}>{activeFilterCount ? `필터 ${activeFilterCount}` : '필터'}</Text></Pressable>
  </View>;
}
```

Set equal widths, 44px minimum height, neutral bordered save button, blue filled filter button, and a bottom offset that stays above the WebView safe area.

- [ ] **Step 3: 타입 검사**

Run: `pnpm --filter comment-filter exec tsc --noEmit`

Expected: PASS.

- [ ] **Step 4: 커밋**

```bash
git add apps/comment-filter/src/interfaces/reader/components/ReaderFloatingControl.tsx apps/comment-filter/src/interfaces/reader/components/ArticleActionBar.tsx
git commit -m "feat(comment-filter): add reader action controls"
```

### Task 3: 리더 화면을 새 행동 배치로 조합

**Files:**

- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx:1-80`
- Modify: `apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx:1650-2090`

**Interfaces:**

- Consumes: `getReaderActionLayout`, `ReaderFloatingControl`, `ArticleActionBar`, existing read/save/filter/request callbacks.
- Produces: 단순한 헤더와 문맥별 플로팅 동작.

- [ ] **Step 1: 배치 규칙과 더보기 상태 연결**

```ts
const actionLayout = React.useMemo(
  () => getReaderActionLayout({ pageKind, canUsePostListActions }),
  [canUsePostListActions, pageKind]
);
const [showMoreActions, setShowMoreActions] = React.useState(false);
```

Import new modules. Remove `handleContinuousPlayback` and its supporting `canStartContinuousPlayback` only when no call site remains.

- [ ] **Step 2: 헤더 단순화**

Keep only the existing search control when `actionLayout.showHeaderSearch` is true. Replace all other current header actions with a `⋯` button. Remove header `담기`, `읽기`, `목록`, `HeaderFilterButton`, and `요청`.

```tsx
<Pressable accessibilityRole="button" accessibilityLabel="더보기" onPress={() => setShowMoreActions(true)} style={S.moreButton}>
  <Text style={[S.moreButtonText, { color: palette.textPrimary }]}>⋯</Text>
</Pressable>
```

- [ ] **Step 3: 상세 바와 플로팅 버튼 삽입**

```tsx
{actionLayout.showArticleActions && <ArticleActionBar onAddToReadingList={handleAddToReadingList} onOpenFilter={() => setShow(true)} activeFilterCount={activeCount} />}
{actionLayout.showFloatingReadingList && <ReaderFloatingControl mode="reading-list" itemCount={readingList.items.length} onPress={() => setShowReadingList(true)} />}
{actionLayout.showFloatingRead && <ReaderFloatingControl mode="read" isReading={isReadingPost} onPress={handleReadPost} />}
```

Render these after the WebView and before modals. Change `speedFab.bottom` from `28` to `88` so it never covers a read FAB.

- [ ] **Step 4: 더보기 요청 메뉴 구현**

```tsx
<Modal visible={showMoreActions} transparent animationType="fade" onRequestClose={() => setShowMoreActions(false)}>
  <Pressable style={S.moreBackdrop} onPress={() => setShowMoreActions(false)}>
    <View style={[S.moreMenu, { backgroundColor: palette.headerBackground }]}>
      <Pressable onPress={() => { setShowMoreActions(false); void onRequest(); }} style={S.moreMenuItem}>
        <Text style={[S.moreMenuText, { color: palette.textPrimary }]}>요청 및 문의</Text>
      </Pressable>
    </View>
  </Pressable>
</Modal>
```

Add `moreButton`, `moreButtonText`, `moreBackdrop`, `moreMenu`, `moreMenuItem`, and `moreMenuText` styles. The menu must close before the request modal opens.

- [ ] **Step 5: 정적 검사와 커밋**

Run: `pnpm --filter comment-filter test && pnpm --filter comment-filter exec tsc --noEmit && git diff --check`

Expected: all tests pass, no TypeScript errors, no whitespace errors.

```bash
git add apps/comment-filter/src/interfaces/reader/screens/ReaderWebViewScreen.tsx
git commit -m "feat(comment-filter): simplify reader actions"
```

### Task 4: Android 에뮬레이터 회귀 검증

**Files:** none unless verification identifies a defect.

- [ ] **Step 1: Debug 설치**

Run: `cd apps/comment-filter/android && ./gradlew :app:installDebug`

Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 2: 목록 확인**

Open a post list. Verify the header has back, title, search, and more only; the `목록 N` lower-right FAB opens the existing reading-list sheet.

- [ ] **Step 3: 상세 확인**

Open a post. Verify the lower-right `읽기` starts immediate TTS without changing `목록 N`; the lower `읽기 목록에 담기` button adds without playing; `필터` opens `FilterModal`; `더보기` opens `요청 및 문의`.

- [ ] **Step 4: TTS 회귀 확인**

Start a saved list item, background the app, and lock/unlock the emulator. Verify native playback continues and notification controls remain available.

- [ ] **Step 5: 최종 작업 트리 확인**

Run: `git status --short`

Expected: only pre-existing unrelated files remain modified or untracked.

## Self-Review

- Spec coverage: Tasks 1–3 implement simplified header, contextual FAB, detail-only save/filter, and request-in-more-menu. Task 4 covers visual, no-autoplay, and native TTS regression checks.
- Placeholder scan: no deferred work markers are present.
- Type consistency: all property names used by the screen are declared in Task 1 or Task 2.
