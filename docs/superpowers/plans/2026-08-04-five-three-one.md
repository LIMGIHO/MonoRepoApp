# 5/3/1 실제 진행형 프로그램 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 하나의 5/3/1 프로그램이 TM과 완료 세션 수를 바탕으로 실제 4주 세트·중량을 생성하게 한다.

**Architecture:** 도메인 `fiveThreeOne` 모듈이 순수하게 진행 상태와 오늘의 메인 세트를 계산한다. `WorkoutLogContext`는 세션을 만들 때 이 계획을 스냅샷으로 저장하고 일반 자동 증량을 우회한다. `ProgramEditorScreen`은 프로토콜의 TM 입력·안내·주차 미리보기를 제공한다.

**Tech Stack:** TypeScript, React Native, Vitest, Expo

## Global Constraints

- 사용자는 4주가 아니라 하나의 프로그램만 본다.
- TM은 실제 1RM과 구분되는 직접 입력값이며, 과거 세션 중량은 수정하지 않는다.
- 클래식 4주 파동만 구현하고 변형 템플릿은 추가하지 않는다.
- 기존 프로그램과 커스텀 프로그램의 동작은 보존한다.

---

### Task 1: 프로토콜 타입과 순수 5/3/1 계산기

**Files:**
- Modify: `apps/daily-health/src/domain/entities/program.ts`
- Modify: `apps/daily-health/src/domain/entities/workoutLog.ts`
- Create: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`
- Create: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`

**Interfaces:**
- Produces: `FiveThreeOneProtocol`, `FiveThreeOneSessionSnapshot`, `buildFiveThreeOneSessionPlan()`
- Consumes: 프로그램, 분할, 완료된 프로토콜 세션 수, 최소 원판 단위

- [x] **Step 1: 주차별 세트와 중량의 실패 테스트를 작성한다**

```ts
expect(plan.week).toBe(2);
expect(plan.mainSetTargets).toEqual([3, 3, 3]);
expect(plan.mainSetWeights).toEqual([70, 80, 90]);
expect(plan.isAmrapSet).toEqual([false, false, true]);
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: 계산 모듈이 없어 FAIL

- [x] **Step 3: 타입과 계산기를 구현한다**

`WorkoutProgram.protocol`과 `WorkoutSessionLog.protocolSession`을 선택 속성으로 추가한다. 계산기는 4주 비율, 세트 목표, 양쪽 최소 원판 단위 반올림, 16세션 후 다음 사이클, TM 미설정을 반환한다.

- [x] **Step 4: 단위 테스트를 통과시킨다**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: PASS

### Task 2: 템플릿과 세션 생성 연결

**Files:**
- Modify: `apps/daily-health/src/domain/programCoach/programDraftBuilder.ts`
- Modify: `apps/daily-health/src/domain/programCoach/programDraftBuilder.test.ts`
- Modify: `apps/daily-health/src/application/contexts/WorkoutLogContext.tsx`
- Modify: `apps/daily-health/src/application/contexts/WorkoutLogContext.test.ts` 또는 새 단위 테스트

**Interfaces:**
- Consumes: `buildFiveThreeOneSessionPlan()`
- Produces: 계산된 메인 세트와 `protocolSession` 스냅샷이 든 운동 세션

- [x] **Step 1: 5/3/1 초안의 프로토콜과 세션 스냅샷 실패 테스트를 추가한다**

```ts
expect(draft.protocol?.kind).toBe('five-three-one');
expect(session.protocolSession).toMatchObject({ kind: 'five-three-one', week: 1 });
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/programCoach/programDraftBuilder.test.ts`

Expected: `protocol` 또는 `protocolSession`이 없어 FAIL

- [x] **Step 3: 새 템플릿과 세션 계획을 연결한다**

새 5/3/1 초안은 프로토콜·4대 리프트·보조 운동을 포함한다. `startSession`은 TM이 설정된 프로그램에 한해 현재 완료 세션 수로 분할을 복제하고 메인 세트만 치환한다. 해당 세션은 일반 자동 증량을 적용하지 않는다.

- [x] **Step 4: 테스트가 통과하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/programCoach/programDraftBuilder.test.ts`

Expected: PASS

### Task 3: TM 설정·주차 안내·AMRAP 표시

**Files:**
- Create: `apps/daily-health/src/presentation/components/FiveThreeOneSetupModal.tsx`
- Create: `apps/daily-health/src/presentation/components/FiveThreeOneProgramGuide.tsx`
- Modify: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx`
- Modify: `apps/daily-health/src/presentation/screens/workout-log/components/ExerciseLogCard.tsx`

**Interfaces:**
- Consumes: 프로토콜과 진행 계산 결과
- Produces: TM 저장 UI, 4주 미리보기, 메인 마지막 세트의 `+` 표시

- [x] **Step 1: AMRAP 라벨의 실패 테스트를 추가한다**

```ts
expect(formatSetTargetLabel({ targetReps: 3, isAmrap: true })).toBe('3+');
expect(formatSetTargetLabel({ targetReps: 5, isAmrap: false })).toBe('5');
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/presentation/screens/workout-log/components/fiveThreeOneLabel.test.ts`

Expected: formatter가 없어 FAIL

- [x] **Step 3: 설정·안내·표시를 구현한다**

프로그램 편집 상단에서 네 TM을 입력한다. 설정 전에는 시작 시 안내하고, 설정 후 현재 사이클·주차·4주 표를 보여준다. 운동 카드의 마지막 메인 세트는 `+`와 RIR 1~2 안내를 보여준다.

- [x] **Step 4: 테스트가 통과하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/presentation/screens/workout-log/components/fiveThreeOneLabel.test.ts`

Expected: PASS

### Task 4: 회귀 검증

**Files:**
- Verify only

- [x] **Step 1: 앱 전체 테스트를 실행한다**

Run: `pnpm --dir apps/daily-health test`

Expected: 모든 테스트 PASS

- [x] **Step 2: 타입 검사를 실행한다**

Run: `pnpm --dir apps/daily-health exec tsc --noEmit`

Expected: 오류 없음

- [x] **Step 3: Android 빌드·에뮬레이터를 실행한다**

Run: `pnpm --dir apps/daily-health android`

Expected: 빌드·설치 성공
