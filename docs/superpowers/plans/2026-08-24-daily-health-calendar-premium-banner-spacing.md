# 헬스독 캘린더 프리미엄 배너 상단 여백 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 캘린더 화면의 프리미엄 배너 위에 남는 상태바 높이 기반 공란을 제거한다.

**Architecture:** `RecordHistoryScreen`의 배너 내부 패딩과 루트의 중복 상단 세이프 에어리어를 제거한다. `react-native-safe-area-context`에서 좌우 인셋만 적용하고, 캘린더의 하단 세이프 에어리어와 나머지 화면 구조는 유지하며, 소스 회귀 테스트로 상단 인셋 재도입을 막는다.

**Tech Stack:** React Native, TypeScript, Vitest, Expo Android emulator

## Global Constraints

- 프리미엄 배너의 색상·내용·하단 영역은 유지한다.
- 캘린더 루트는 `edges={['left', 'right']}`만 사용한다.
- `insets.top` 또는 별도 상단 인셋 패딩을 프리미엄 배너에 추가하지 않는다.

### Task 1: 캘린더 배너 상단 여백 제거

**Files:**
- Create: `apps/daily-health/src/presentation/screens/RecordHistoryScreen.test.ts`
- Modify: `apps/daily-health/src/presentation/screens/RecordHistoryScreen.tsx:2,17,119,369,372`

**Interfaces:**
- Test consumes the `RecordHistoryScreen.tsx` source string.
- Screen continues rendering the same premium banner, without `useSafeAreaInsets` or `insets.top`.

- [ ] **Step 1: Write the failing test**

```typescript
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const source = readFileSync('RecordHistoryScreen.tsx', 'utf8');

describe('캘린더 프리미엄 배너 상단 여백', () => {
  it('배너 내부에 상태바 인셋 여백을 넣지 않는다', () => {
    expect(source).not.toContain('useSafeAreaInsets');
    expect(source).not.toContain('insets.top');
    expect(source).not.toMatch(/premiumBanner[^\\n]*paddingTop/);
    expect(source).toContain("from 'react-native-safe-area-context'");
    expect(source).toContain("<SafeAreaView edges={['left', 'right']} style={styles.container}>");
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run:

```bash
pnpm exec vitest run src/presentation/screens/RecordHistoryScreen.test.ts
```

Expected: FAIL because the current screen imports `useSafeAreaInsets`, reads `insets`, and applies `paddingTop: Math.max(8, insets.top)` to the premium banner.

- [ ] **Step 3: Write the minimal implementation**

Remove the React Native `SafeAreaView` import and the `useSafeAreaInsets` hook call. Import `SafeAreaView` from `react-native-safe-area-context`, render it with only horizontal edges, and render the banner without inline top padding:

```tsx
import { SafeAreaView } from 'react-native-safe-area-context';

<SafeAreaView edges={['left', 'right']} style={styles.container}>
{isActivePremiumMemo && (
  <View style={styles.premiumBanner}>
    <Text style={styles.premiumBannerText}>✨ 프리미엄 회원</Text>
    <Text style={styles.premiumBannerSubtext}>클라우드 백업 활성화</Text>
  </View>
)}
</SafeAreaView>
```

- [ ] **Step 4: Run focused and full verification**

Run:

```bash
pnpm exec vitest run src/presentation/screens/RecordHistoryScreen.test.ts
pnpm test
pnpm exec tsc --noEmit
git diff --check
```

Expected: the focused test passes; the app test suite and TypeScript check pass; `git diff --check` emits no errors.

- [ ] **Step 5: Reload and verify the Android emulator**

Reload the running Metro bundle, open the Calendar tab, and verify that the premium banner begins directly below the status-bar area without an extra blank strip. Verify the banner text and bottom tab bar remain visible.
