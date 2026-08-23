# 5/3/1 안정화 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 5/3/1 FSL 5×5가 TM 설정부터 세션 완료, 다음 운동일 전환, 보조운동 중량 관리, 주차·사이클 표시까지 실제 운동 흐름에서 일관되게 작동하게 한다.

**Architecture:** 5/3/1 고유 규칙은 `domain/programProtocols/fiveThreeOne.ts`에 남기고, 세션 상태 전이와 저장은 `WorkoutLogContext`가 책임진다. 화면은 프로토콜 메인/FSL과 사용자 설정 보조운동을 명확히 구분하며, 세션 완료는 반드시 저장 완료 후 다음 화면 상태를 계산한다.

**Tech Stack:** TypeScript, React Native/Expo, React Context, SQLite/Supabase 동기화, Vitest

## Global Constraints

- 클래식 4주 5/3/1과 FSL 5×5 규칙은 변경하지 않는다.
- 메인 리프트와 FSL만 TM 기반 자동 중량으로 관리한다.
- 보조운동의 중량은 TM으로 추정하지 않으며, 사용자별 시작 중량·증량 규칙을 별도로 관리한다.
- 완료된 세션의 `protocolSession` 스냅샷은 과거 기록의 중량·주차를 바꾸지 않는다.
- 로컬 저장 성공 전에는 세션 완료 UI나 다음 분할 전환을 확정하지 않는다.
- 기존 5/3/1 및 커뮤니티 가져오기 데이터도 TM 설정 요구와 프로토콜 식별을 유지한다.
- 기존의 5/3/1 외 프로그램 동작은 바꾸지 않는다.

---

## 파일 구조와 책임

- `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`: 5/3/1 식별, 주차·사이클·TM/FSL 계획, 보조운동 식별 계약.
- `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`: 16세션 계산과 보조운동 비간섭 회귀 테스트.
- `apps/daily-health/src/application/contexts/WorkoutLogContext.tsx`: 세션 저장·완료의 원자적 상태 전이.
- `apps/daily-health/src/application/contexts/WorkoutLogContext.test.tsx` (새 파일): 저장 완료 뒤 완료 상태를 소비자가 관찰하는 계약 테스트.
- `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx`: 강도 선택 → 저장 → 세션 완료 → 다음 분할 안내 UI 오케스트레이션.
- `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.test.ts`: 5/3/1 완료와 분할 전환 UI 회귀 테스트.
- `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx`: TM 관리 메인/FSL과 보조운동 설정을 구분하는 편집 UI.
- `apps/daily-health/src/presentation/components/FiveThreeOneProgramGuide.tsx`: 현재 주차, 회복 주, 보조운동 설정 원칙 안내.
- `apps/daily-health/src/presentation/components/FiveThreeOneAssistanceSetup.tsx` (새 파일): 보조운동 시작 중량·증량 단위를 편집하는 독립 UI.

### Task 1: 실제 완료 흐름을 재현하는 회귀 테스트를 먼저 추가한다

**Files:**

- Modify: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.test.ts`
- Create: `apps/daily-health/src/application/contexts/WorkoutLogContext.test.tsx`

**Consumes:** `updateSession()`, `completeSession()`, `handleSelectCompletionIntensity()`, `handleSelectDayFromPicker()`.

**Produces:** 저장 완료 이후에만 세션 완료·분할 전환이 허용되는 회귀 계약.

- [ ] **Step 1: 실패하는 세션 완료 순서 테스트를 작성한다.**

```ts
it('강도 저장이 끝난 뒤에만 5/3/1 세션을 완료한다', async () => {
  const events: string[] = [];
  const updateSession = vi.fn(async () => { events.push('intensity-saved'); });
  const completeSession = vi.fn(async () => { events.push('session-completed'); });

  await selectCompletionIntensity('normal', { updateSession, completeSession });

  expect(events).toEqual(['intensity-saved', 'session-completed']);
});
```

- [ ] **Step 2: 완료 후 다음 분할 전환 테스트를 작성한다.**

```ts
expect(selectDay({ dayId: 'coach-531-deadlift', session: completedSession })).toEqual({
  kind: 'blocked',
  reason: 'completed-session',
});
expect(selectNextFiveThreeOneDay(completedSession)).toEqual('coach-531-deadlift');
```

- [ ] **Step 3: 새 테스트를 실행해 현재 완료 처리의 비동기 누락 또는 화면 상태 경합을 재현한다.**

Run: `pnpm --dir apps/daily-health test src/presentation/screens/workout-log/WorkoutLogScreen.test.ts src/application/contexts/WorkoutLogContext.test.tsx`

Expected: 현재 구현의 `completeSession()` 비대기 또는 상태 갱신 순서가 계약과 다르면 FAIL.

### Task 2: 세션 완료를 저장 완료 기준의 단일 전이로 만든다

**Files:**

- Modify: `apps/daily-health/src/application/contexts/WorkoutLogContext.tsx`
- Modify: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx`
- Test: `apps/daily-health/src/application/contexts/WorkoutLogContext.test.tsx`
- Test: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.test.ts`

**Consumes:** `updateSession(sessionId, updater) => Promise<void>`.

**Produces:** `completeSession(sessionId, endedAt?) => Promise<void>`가 로컬 저장 완료 후 resolve되는 계약과 `performCompletion()`의 단일 종료 경로.

- [ ] **Step 1: 컨텍스트 완료 함수가 저장을 기다리는지 구현한다.**

```ts
const completeSession = useCallback(async (sessionId: string, endedAt?: number) => {
  await finishSession(sessionId, 'completed', endedAt);
  void syncWorkoutLogs([sessionId]);
}, [finishSession, syncWorkoutLogs]);
```

- [ ] **Step 2: 화면 완료 함수가 완료 Promise를 기다리게 한다.**

```ts
clearRestNotifications();
await completeSession(sessionId, timestamp);
```

- [ ] **Step 3: 완료 중복 방지 ref는 `finally`에서만 해제되도록 유지하고, 저장 실패 시 오류 알림과 `in-progress` 보존을 검증한다.**

```ts
try {
  await completeSession(sessionId, timestamp);
} catch {
  Alert.alert('운동 완료 실패', '기록을 저장하지 못했습니다. 잠시 후 다시 시도해주세요.');
}
```

- [ ] **Step 4: Task 1 테스트를 통과시킨다.**

Run: `pnpm --dir apps/daily-health test src/presentation/screens/workout-log/WorkoutLogScreen.test.ts src/application/contexts/WorkoutLogContext.test.tsx`

Expected: PASS.

### Task 3: 5/3/1 보조운동의 시작 중량과 증량을 별도 설정으로 관리한다

**Files:**

- Modify: `apps/daily-health/src/domain/entities/program.ts`
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`
- Modify: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx`
- Create: `apps/daily-health/src/presentation/components/FiveThreeOneAssistanceSetup.tsx`
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`
- Create: `apps/daily-health/src/presentation/components/FiveThreeOneAssistanceSetup.test.ts`

**Consumes:** `ProgramExercise.weightKg`, `ProgramExercise.autoIncrementKg`, `isFiveThreeOneProtocolManagedExercise()`.

**Produces:** 메인/FSL을 제외한 각 보조운동의 0kg 방지용 시작 중량 및 성공 시 증량 설정.

- [ ] **Step 1: 보조운동 판별과 TM 비적용의 실패 테스트를 작성한다.**

```ts
expect(isFiveThreeOneProtocolManagedExercise(plan, 'coach-531-squat-rdl')).toBe(false);
expect(applyFiveThreeOnePlanToDay(day, plan).exercises.find((item) => item.id === 'coach-531-squat-rdl'))
  .toMatchObject({ weightKg: 60, autoIncrementKg: 2.5 });
```

- [ ] **Step 2: 5/3/1 기본 초안에 보조운동별 안전한 시작 중량과 증량 단위를 명시한다.**

```ts
exercise('romanian-deadlift', 3, 8, 120, 'weight', { weightKg: 40, autoIncrementKg: 2.5 })
```

`exercise()`의 인자 확장은 5/3/1 초안에만 적용하며, 다른 템플릿의 0kg 초기값 정책은 변경하지 않는다.

- [ ] **Step 3: 프로그램 편집 화면에 `보조운동 중량` 섹션을 추가한다.**

```tsx
{isFiveThreeOneProgram && !isTmManagedExercise ? (
  <FiveThreeOneAssistanceSetup
    exercise={exercise}
    onChangeWeight={onUpdateExerciseWeight}
    onChangeIncrement={onUpdateExerciseIncrement}
  />
) : null}
```

- [ ] **Step 4: 시작 중량이 0이면 ‘첫 수행 전 입력 필요’로 표시하고, 0kg 세션 시작은 막지 않는다.**

사용자가 맨몸·미정 중량 보조운동을 기록할 수 있어야 하므로, 차단 대신 명확한 경고와 편집 진입을 제공한다.

- [ ] **Step 5: 도메인·컴포넌트 테스트를 통과시킨다.**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts src/presentation/components/FiveThreeOneAssistanceSetup.test.ts`

Expected: PASS.

### Task 4: 주차·사이클·회복 주 상태를 기록과 편집 화면에서 일치시킨다

**Files:**

- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`
- Modify: `apps/daily-health/src/presentation/components/FiveThreeOneProgramGuide.tsx`
- Modify: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx`
- Modify: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx`

**Consumes:** `getFiveThreeOneProgress()`, `FiveThreeOneSessionSnapshot`.

**Produces:** 현재 진행 상태와 이미 시작한 세션 스냅샷을 구분해 표시하는 UI.

- [ ] **Step 1: 16회 완료 뒤 다음 사이클과 상·하체 TM 증량을 보여 주는 실패 테스트를 확장한다.**

```ts
expect(getFiveThreeOneProgress({ program, sessions: completedSessions(16) })).toEqual({
  cycle: 2,
  week: 1,
  completedSessionsInCycle: 0,
});
expect(buildFiveThreeOneSessionPlan({ program, day: deadliftDay, sessions: completedSessions(16) })?.mainSetWeights)
  .toEqual([81, 94, 107]);
```

- [ ] **Step 2: 운동 기록 화면은 `activeSession.protocolSession`을 우선 표시하고, 새 세션이 없을 때만 현재 진행 상태를 사용한다.**

```ts
const displayedProtocolState = activeSession?.protocolSession?.kind === 'five-three-one'
  ? activeSession.protocolSession
  : getFiveThreeOneProgress({ program: selectedProgram, sessions });
```

- [ ] **Step 3: 회복 주에는 FSL 없음, AMRAP 없음, ‘회복 주’ 안내가 세 화면에서 같은 문구로 보이는지 테스트한다.**

- [ ] **Step 4: 테스트를 통과시킨다.**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts src/presentation/screens/workout-log/WorkoutLogScreen.test.ts`

Expected: PASS.

### Task 5: 레거시·커뮤니티 가져오기와 실제 기기 회귀를 검증한다

**Files:**

- Modify: `apps/daily-health/src/presentation/screens/community/CommunityScreen.test.ts`
- Modify: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.test.ts`
- Verify only: `apps/daily-health/scripts/upload_five_three_one_fsl.mjs`

**Consumes:** `isFiveThreeOneProgram()`, `requiresFiveThreeOneTrainingMax()`, 커뮤니티 프로그램의 `protocol` 직렬화.

**Produces:** 기존 및 새 5/3/1 프로그램이 TM 설정·계획·세션 완료 흐름을 잃지 않는 회귀 보장.

- [ ] **Step 1: 프로토콜 없는 레거시 5/3/1과 커뮤니티 가져오기 데이터가 TM 설정 화면으로 이동하는 테스트를 추가한다.**

```ts
expect(requiresFiveThreeOneTrainingMax(legacyFiveThreeOne)).toBe(true);
expect(importedProgram.protocol).toMatchObject({ kind: 'five-three-one' });
```

- [ ] **Step 2: Android 디버그 앱에서 네 운동일을 각각 새 세션으로 열어 다음을 수동 점검한다.**

| 운동일 | 1주차 메인 | FSL |
| --- | --- | --- |
| 스쿼트 (TM 100) | 65 / 75 / 85kg | 65kg × 5 |
| 벤치 (TM 75) | 49 / 56 / 64kg | 49kg × 5 |
| 데드리프트 (TM 120) | 78 / 90 / 102kg | 78kg × 5 |
| 오버헤드 프레스 (TM 45) | 29 / 34 / 38kg | 29kg × 5 |

각 세트의 완료·실패·길게 눌러 세부 설정·세션 완료·다음 분할 전환을 확인한다. 타이머 보조운동은 준비 5초와 목표 시간 종료 후 완료 기록까지 점검한다.

- [ ] **Step 3: 전체 회귀 검사를 실행한다.**

Run: `pnpm --dir apps/daily-health test`

Expected: 모든 테스트 PASS.

- [ ] **Step 4: 타입과 Android 디버그 빌드를 검증한다.**

Run: `pnpm --dir apps/daily-health exec tsc --noEmit`

Expected: 오류 없음.

Run: `pnpm --dir apps/daily-health android`

Expected: Android 디버그 앱 설치와 기동 성공.

## 계획 자체 점검

- 범위: 5/3/1의 실제 사용 완성도만 다루며 StrongLifts 5×5·근비대 템플릿의 규칙 구현은 포함하지 않는다.
- 상태 일관성: 강도 저장, 완료 저장, 분할 전환의 순서를 한 가지 경로로 고정한다.
- 데이터 안전: 보조운동은 TM 추정값으로 덮어쓰지 않고 프로그램에 저장된 개별 값만 사용한다.
- 검증: 단위·화면·레거시·커뮤니티·실기기 검증을 모두 포함한다.
