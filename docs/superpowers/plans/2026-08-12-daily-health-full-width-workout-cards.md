# 헬스독 운동 기록 카드 전체 폭 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 일반·왼손·오른손 모드 모두에서 운동 카드만 화면 좌우 8dp 여백으로 넓힌다.

**Architecture:** 스크롤 컨테이너의 모드별 패딩과 목표 카드 여백의 차이를 순수 함수로 계산한다. `WorkoutLogScreen`은 계산 결과를 운동 카드 래퍼에만 적용해 다른 화면 요소와 카드 내부 한손 정렬을 유지한다.

**Tech Stack:** React Native 0.79, TypeScript 5.8, Vitest 3

## Global Constraints

- 운동 카드의 최종 좌우 바깥 여백은 일반·왼손·오른손 모드 모두 8dp다.
- 날짜·세션 통계·분할 정보·강도 선택·메모의 기존 폭은 변경하지 않는다.
- `ExerciseLogCard.tsx`, `styles.ts`, `setCircleLayout.ts`의 기존 미커밋 변경은 수정하지 않는다.
- `WorkoutLogScreen.tsx`의 기존 미커밋 변경을 보존하고 카드 래퍼 관련 코드만 추가한다.
- 사용자가 커밋을 요청하지 않았고 관련 파일에 기존 변경이 있으므로 구현 결과는 별도 커밋하지 않는다.

---

### Task 1: 운동 카드 바깥 여백 계산과 화면 연결

**Files:**

- Create: `apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.test.ts`
- Create: `apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.ts`
- Modify: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx`

**Interfaces:**

- Produces: `getWorkoutCardMargins(input: { oneHandEnabled: boolean; primaryHand: 'left' | 'right' }): { marginLeft: number; marginRight: number }`
- Consumes: `oneHandEnabled`, `preferLeftHand` from `WorkoutLogScreen`

- [x] **Step 1: 실패하는 여백 규칙 테스트 작성**

```ts
import { describe, expect, it } from 'vitest';

import { getWorkoutCardMargins } from './workoutCardLayout';

describe('getWorkoutCardMargins', () => {
  it('일반 모드에서 카드가 화면 좌우 8dp를 남기도록 확장한다', () => {
    expect(getWorkoutCardMargins({ oneHandEnabled: false, primaryHand: 'right' })).toEqual({
      marginLeft: -8,
      marginRight: -8,
    });
  });

  it('왼손 모드의 비대칭 부모 패딩을 상쇄한다', () => {
    expect(getWorkoutCardMargins({ oneHandEnabled: true, primaryHand: 'left' })).toEqual({
      marginLeft: -12,
      marginRight: -40,
    });
  });

  it('오른손 모드의 비대칭 부모 패딩을 상쇄한다', () => {
    expect(getWorkoutCardMargins({ oneHandEnabled: true, primaryHand: 'right' })).toEqual({
      marginLeft: -40,
      marginRight: -12,
    });
  });
});
```

- [x] **Step 2: 테스트가 기능 부재로 실패하는지 확인**

Run: `pnpm --filter daily-health exec vitest run src/presentation/screens/workout-log/workoutCardLayout.test.ts`

Expected: FAIL — `./workoutCardLayout` 모듈을 찾지 못한다.

- [x] **Step 3: 최소 여백 계산 구현 작성**

```ts
const TARGET_CARD_GUTTER = 8;
const DEFAULT_CONTENT_PADDING = 16;
const ONE_HAND_NEAR_PADDING = 20;
const ONE_HAND_FAR_PADDING = 48;

export type WorkoutCardLayoutInput = {
  oneHandEnabled: boolean;
  primaryHand: 'left' | 'right';
};

export function getWorkoutCardMargins({
  oneHandEnabled,
  primaryHand,
}: WorkoutCardLayoutInput): { marginLeft: number; marginRight: number } {
  if (!oneHandEnabled) {
    const margin = TARGET_CARD_GUTTER - DEFAULT_CONTENT_PADDING;
    return { marginLeft: margin, marginRight: margin };
  }

  const leftPadding = primaryHand === 'left' ? ONE_HAND_NEAR_PADDING : ONE_HAND_FAR_PADDING;
  const rightPadding = primaryHand === 'left' ? ONE_HAND_FAR_PADDING : ONE_HAND_NEAR_PADDING;
  return {
    marginLeft: TARGET_CARD_GUTTER - leftPadding,
    marginRight: TARGET_CARD_GUTTER - rightPadding,
  };
}
```

- [x] **Step 4: 여백 규칙 테스트 통과 확인**

Run: `pnpm --filter daily-health exec vitest run src/presentation/screens/workout-log/workoutCardLayout.test.ts`

Expected: PASS — 3 tests.

- [x] **Step 5: 운동 카드 래퍼에만 여백 적용**

`WorkoutLogScreen.tsx`에 함수를 import하고 한손 상태 선언 뒤 계산한다.

```ts
import { getWorkoutCardMargins } from './workoutCardLayout';

const workoutCardMargins = useMemo(
  () =>
    getWorkoutCardMargins({
      oneHandEnabled,
      primaryHand: preferLeftHand ? 'left' : 'right',
    }),
  [oneHandEnabled, preferLeftHand]
);
```

운동 카드의 기존 래퍼에만 계산 결과를 추가한다.

```tsx
<View key={exercise.id} collapsable={false} style={workoutCardMargins}>
  <ExerciseLogCard {...existingProps} />
</View>
```

- [x] **Step 6: 전체 검증**

Run: `pnpm --filter daily-health exec vitest run src/presentation/screens/workout-log/workoutCardLayout.test.ts src/presentation/screens/workout-log/setCircleLayout.test.ts src/presentation/screens/workout-log/components/platesDiff.test.ts`

Expected: PASS.

Run: `pnpm --filter daily-health exec tsc --noEmit`

Expected: exit code 0.

Run: `git diff --check -- apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.ts apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.test.ts`

Expected: no output.

Run: `git diff -- apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.ts apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.test.ts`

Expected: 기존 화면 변경은 유지되고, 이번 작업은 import·memo·카드 래퍼 스타일과 신규 순수 함수·테스트로 한정된다.

## Self-Review

- Spec coverage: Task 1이 세 모드의 8dp 카드 여백과 카드 외 요소 불변을 모두 다룬다.
- Placeholder scan: 구현 코드, 테스트, 명령과 기대 결과가 모두 명시되어 있다.
- Type consistency: `getWorkoutCardMargins` 입력과 `WorkoutLogScreen` 호출의 필드명이 일치한다.
