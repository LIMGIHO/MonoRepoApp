# 5/3/1 TM 자동 채움 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** SBD 중 하나의 1RM만 입력하면 5/3/1의 네 리프트 TM을 자동 추정하고 사용자가 저장 전에 개별 값을 수정할 수 있게 한다.

**Architecture:** 추정 비율과 90% TM 변환은 `domain/programProtocols`의 순수 함수로 둔다. `FiveThreeOneSetupModal`은 기준 리프트 선택·1RM 입력·자동 채움 버튼만 담당하며, 기존 네 TM 입력값을 자동 결과로 갱신한 뒤 사용자가 그대로 편집하도록 유지한다.

**Tech Stack:** TypeScript, React Native, Vitest, Expo

## Global Constraints

- TM은 추정 또는 직접 입력한 각 리프트 1RM의 90%다.
- 자동 추정 대상은 스쿼트·벤치프레스·데드리프트·오버헤드프레스 네 리프트다.
- 기준 1RM은 스쿼트·벤치프레스·데드리프트만 선택할 수 있다.
- 자동 계산 결과는 2.5kg 단위로 반올림한다.
- 자동 채운 뒤 네 TM 입력칸은 모두 사용자가 직접 수정할 수 있어야 한다.
- 0 이하 또는 숫자가 아닌 기준 1RM으로는 자동 채우지 않는다.

---

### Task 1: TM 추정 도메인 함수

**Files:**
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`
- Modify: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.test.ts`

**Interfaces:**
- Produces: `estimateFiveThreeOneTrainingMaxes(input: { sourceLift: 'squat' | 'bench-press' | 'deadlift'; oneRepMaxKg: number }): Record<FiveThreeOneLift, number> | null`
- Consumes: `FiveThreeOneLift` from `apps/daily-health/src/domain/entities/program.ts`

- [ ] **Step 1: Write the failing tests**

```ts
expect(estimateFiveThreeOneTrainingMaxes({ sourceLift: 'squat', oneRepMaxKg: 200 })).toEqual({
  squat: 180,
  'bench-press': 135,
  deadlift: 215,
  'overhead-press': 80,
});
expect(estimateFiveThreeOneTrainingMaxes({ sourceLift: 'bench-press', oneRepMaxKg: 100 })).toEqual({
  squat: 122.5,
  'bench-press': 90,
  deadlift: 145,
  'overhead-press': 55,
});
expect(estimateFiveThreeOneTrainingMaxes({ sourceLift: 'deadlift', oneRepMaxKg: 0 })).toBeNull();
```

- [ ] **Step 2: Run the tests to verify failure**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: FAIL because `estimateFiveThreeOneTrainingMaxes` is not exported.

- [ ] **Step 3: Implement the minimal estimator**

```ts
type FiveThreeOneSourceLift = Exclude<FiveThreeOneLift, 'overhead-press'>;

const ONE_REP_MAX_RATIOS: Record<FiveThreeOneSourceLift, Record<FiveThreeOneLift, number>> = {
  squat: { squat: 1, 'bench-press': 0.75, deadlift: 1.2, 'overhead-press': 0.45 },
  'bench-press': { squat: 1.35, 'bench-press': 1, deadlift: 1.6, 'overhead-press': 0.6 },
  deadlift: { squat: 0.83, 'bench-press': 0.63, deadlift: 1, 'overhead-press': 0.38 },
};

export const estimateFiveThreeOneTrainingMaxes = (input: {
  sourceLift: FiveThreeOneSourceLift;
  oneRepMaxKg: number;
}): Record<FiveThreeOneLift, number> | null => {
  if (!Number.isFinite(input.oneRepMaxKg) || input.oneRepMaxKg <= 0) return null;
  return Object.fromEntries(
    Object.entries(ONE_REP_MAX_RATIOS[input.sourceLift]).map(([lift, ratio]) => [
      lift,
      Math.round((input.oneRepMaxKg * ratio * 0.9) / 2.5) * 2.5,
    ])
  ) as Record<FiveThreeOneLift, number>;
};
```

- [ ] **Step 4: Run the domain tests to verify success**

Run: `pnpm --dir apps/daily-health test src/domain/programProtocols/fiveThreeOne.test.ts`

Expected: PASS with all 5/3/1 tests green.

### Task 2: TM 설정 모달 자동 채움 UI

**Files:**
- Modify: `apps/daily-health/src/presentation/components/FiveThreeOneSetupModal.tsx`
- Create: `apps/daily-health/src/presentation/components/FiveThreeOneSetupModal.test.ts`

**Interfaces:**
- Consumes: `estimateFiveThreeOneTrainingMaxes` from `fiveThreeOne.ts`
- Produces: an editable `values: Record<FiveThreeOneLift, string>` filled from the selected 1RM

- [ ] **Step 1: Write the failing modal source test**

```ts
expect(source).toContain('기준 1RM으로 자동 채우기');
expect(source).toContain('TM 자동 채우기');
expect(source).toContain('estimateFiveThreeOneTrainingMaxes');
expect(source).toContain('onChangeText={(value) => setValues');
```

- [ ] **Step 2: Run the test to verify failure**

Run: `pnpm --dir apps/daily-health test src/presentation/components/FiveThreeOneSetupModal.test.ts`

Expected: FAIL because the modal does not yet include the automatic-fill controls.

- [ ] **Step 3: Add source-lift state and fill action**

```ts
const [sourceLift, setSourceLift] = useState<FiveThreeOneSourceLift>('squat');
const [oneRepMaxKg, setOneRepMaxKg] = useState('');

const fillTrainingMaxes = () => {
  const estimated = estimateFiveThreeOneTrainingMaxes({
    sourceLift,
    oneRepMaxKg: Number.parseFloat(oneRepMaxKg.replace(',', '.')),
  });
  if (!estimated) return;
  setValues(Object.fromEntries(
    Object.entries(estimated).map(([lift, value]) => [lift, String(value)])
  ) as Record<FiveThreeOneLift, string>);
};
```

Render pressable choices for `스쿼트`, `벤치프레스`, `데드리프트`, a decimal keyboard input for 1RM, an enabled-only-for-positive-value `TM 자동 채우기` button, and the text `자동값은 시작점이니, 본인 기록에 맞게 수정하세요.` above the existing editable TM fields.

- [ ] **Step 4: Run the modal test to verify success**

Run: `pnpm --dir apps/daily-health test src/presentation/components/FiveThreeOneSetupModal.test.ts`

Expected: PASS.

### Task 3: Full verification and debug reload

**Files:**
- Verify only: `apps/daily-health/src/domain/programProtocols/fiveThreeOne.ts`
- Verify only: `apps/daily-health/src/presentation/components/FiveThreeOneSetupModal.tsx`

- [ ] **Step 1: Run all tests and TypeScript validation**

Run: `pnpm --dir apps/daily-health test && pnpm --dir apps/daily-health exec tsc --noEmit`

Expected: all Vitest tests pass and TypeScript exits 0.

- [ ] **Step 2: Confirm Metro serves the updated Android bundle**

Run: `curl -fsS 'http://127.0.0.1:8081/apps/daily-health/index.ts.bundle?platform=android&dev=true&minify=false' | rg -m 1 '기준 1RM으로 자동 채우기'`

Expected: output contains `기준 1RM으로 자동 채우기`.

- [ ] **Step 3: Keep the debug app open**

Run: `adb -s emulator-5554 shell dumpsys window | rg -m 1 'com.healthdog.app.debug'`

Expected: `com.healthdog.app.debug/com.healthdog.app.MainActivity` is focused, so subsequent JavaScript changes are Fast Refreshed.
