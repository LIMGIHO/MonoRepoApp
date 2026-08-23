# 5/3/1 FSL 5×5 보충운동 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 클래식 5/3/1 메인 세트 뒤에 실제 FSL 5×5 보충 세트를 자동 생성한다.

**Architecture:** 순수 `fiveThreeOne` 계산기는 메인 세트와 FSL 운동 정의를 함께 만든다. 세션 변환 함수는 메인 운동 뒤에 FSL 기록 항목을 삽입하고, 화면은 FSL 원칙과 회복 주 생략을 안내한다.

**Tech Stack:** TypeScript, React Native, Vitest, Expo

## Global Constraints

- FSL은 1~3주차에만 생성하며, 그 주 첫 메인 세트 중량으로 같은 리프트 5회 5세트를 만든다.
- 4주차 회복 주에는 FSL을 생성하지 않는다.
- 기존 보조 운동 두 개는 유지하고, FSL에는 AMRAP·자동 증량을 적용하지 않는다.
- SSL, BBB, BBS, Triumvirate 선택 기능은 추가하지 않는다.

---

### Task 1: FSL 계획의 실패 테스트

**Files:**
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`

**Interfaces:**
- Consumes: `buildFiveThreeOneSessionPlan()`, `applyFiveThreeOnePlanToDay()`
- Produces: 1~3주 FSL 중량과 4주 생략 동작을 보장하는 회귀 테스트

- [x] **Step 1: 2주차 FSL의 실패 테스트를 작성한다**

```ts
expect(plan?.fsl).toMatchObject({
  weightKg: 70,
  setTargets: [5, 5, 5, 5, 5],
  setWeights: [70, 70, 70, 70, 70],
});
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: `fsl`이 없어 FAIL

- [x] **Step 3: 4주차 FSL 생략의 실패 테스트를 작성한다**

```ts
expect(plan?.isDeload).toBe(true);
expect(plan?.fsl).toBeNull();
```

- [x] **Step 4: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: 회복 주에도 FSL이 생성되어야 하는 새 계약을 아직 충족하지 못해 FAIL

### Task 2: 도메인 FSL 계산과 세션 변환

**Files:**
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`

**Interfaces:**
- Produces: `FiveThreeOneSessionPlan.fsl`와 FSL 기록용 `ProgramExercise`
- Consumes: 첫 메인 세트 중량, 메인 운동 정의, 회복 주 여부

- [x] **Step 1: 최소 FSL 운동 정의를 구현한다**

```ts
fsl: definition.isDeload ? null : {
  id: `${mainLift.exerciseId}-fsl`,
  name: `${mainExercise.name} FSL 5×5`,
  setTargets: [5, 5, 5, 5, 5],
  setWeights: Array.from({ length: 5 }, () => mainSetWeights[0]),
}
```

- [x] **Step 2: 메인 운동 바로 뒤에 FSL을 삽입한다**

```ts
return exercise.id === plan.mainExerciseId
  ? [plannedMainExercise, ...(plan.fsl ? [plan.fsl] : [])]
  : [exercise];
```

- [x] **Step 3: 도메인 테스트를 통과시킨다**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: PASS

### Task 3: 기본 템플릿·안내 표시

**Files:**
- Modify: `apps/daily-health/src/domain/programCoach/programDraftBuilder.test.ts`
- Modify: `apps/daily-health/src/domain/programCoach/programDraftBuilder.ts`
- Modify: `apps/daily-health/src/presentation/components/FiveThreeOneProgramGuide.tsx`

**Interfaces:**
- Consumes: FSL이 런타임에 생성되는 5/3/1 프로토콜
- Produces: 기본 프로그램 이름과 안내에서 FSL 사용을 명확히 보여 주는 UI

- [x] **Step 1: 초안 이름의 실패 테스트를 작성한다**

```ts
expect(draft.name).toBe('5/3/1 FSL 5×5 근력 4일');
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/programCoach/programDraftBuilder.test.ts`

Expected: 기존 이름 때문에 FAIL

- [x] **Step 3: 템플릿 이름과 안내 문구를 FSL 원칙으로 바꾼다**

```ts
name: '5/3/1 FSL 5×5 근력 4일'
```

- [x] **Step 4: 초안 테스트를 통과시킨다**

Run: `pnpm --dir apps/daily-health test src/domain/programCoach/programDraftBuilder.test.ts`

Expected: PASS

### Task 4: 전체 회귀 검증

**Files:**
- Verify only

- [x] **Step 1: 앱 전체 테스트를 실행한다**

Run: `pnpm --dir apps/daily-health test`

Expected: 모든 테스트 PASS

- [x] **Step 2: 타입 검사를 실행한다**

Run: `pnpm --dir apps/daily-health exec tsc --noEmit`

Expected: 오류 없음

- [x] **Step 3: Android 빌드를 실행한다**

Run: `pnpm --dir apps/daily-health android`

Expected: 빌드·설치 성공
