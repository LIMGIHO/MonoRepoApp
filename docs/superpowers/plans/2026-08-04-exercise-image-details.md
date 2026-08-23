# 운동 이미지 상세 정보 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 프리셋 운동 이미지를 확대할 때 조사된 타깃 부위와 안전 요약을 함께 표시한다.

**Architecture:** 도메인 계층의 불변 운동 정보 사전이 ID와 이름 조회 함수를 제공한다. 표현 계층의 `ExerciseImage`는 이 결과가 있을 때만 이미지 뷰어 위에 정보 패널을 렌더링한다. 커스텀 운동은 데이터를 만들지 않아 기존 동작을 보존한다.

**Tech Stack:** TypeScript, React Native, react-native-image-viewing, Vitest

## Global Constraints

- AI 요청·네트워크 요청 없이 앱에 내장된 정보만 사용한다.
- 프리셋 이외의 운동에는 타깃 부위를 추측해 표시하지 않는다.
- 모든 정보는 한국어로, 간결한 운동·안전 안내만 제공한다.

---

### Task 1: 운동 상세 정보 도메인 사전

**Files:**
- Create: `apps/daily-health/src/domain/constants/exerciseDetails.ts`
- Create: `apps/daily-health/src/domain/constants/exerciseDetails.test.ts`

**Interfaces:**
- Produces: `ExerciseDetail`, `getExerciseDetail({ presetId?, name? }): ExerciseDetail | null`
- Consumes: `EXERCISE_PRESETS`의 프리셋 ID와 이름

- [x] **Step 1: 실패하는 테스트를 작성한다**

```ts
expect(getExerciseDetail({ presetId: 'bench-press' })).toMatchObject({
  primaryTargets: ['대흉근'],
  secondaryTargets: ['삼두근', '전면 삼각근'],
});
expect(getExerciseDetail({ name: '바벨 스쿼트' })?.purpose).toContain('무릎');
expect(getExerciseDetail({ name: '내가 만든 운동' })).toBeNull();
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/constants/exerciseDetails.test.ts`

Expected: `getExerciseDetail`를 찾지 못해 FAIL

- [x] **Step 3: 최소 도메인 구현을 추가한다**

```ts
export type ExerciseDetail = {
  primaryTargets: string[];
  secondaryTargets: string[];
  purpose: string;
  safetyCue: string;
};

export const getExerciseDetail = (input: { presetId?: string | null; name?: string | null }) =>
  input.presetId ? detailsByPresetId[input.presetId] ?? null : findByName(input.name);
```

`EXERCISE_PRESETS`의 19개 항목을 모두 넣고 이름 조회는 해당 프리셋 이름만 허용한다.

- [x] **Step 4: 테스트가 통과하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/constants/exerciseDetails.test.ts`

Expected: PASS

### Task 2: 이미지 확대 화면의 정보 패널

**Files:**
- Modify: `apps/daily-health/src/presentation/components/ExerciseImage.tsx`
- Modify: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx`
- Modify: `apps/daily-health/src/presentation/screens/workout-log/components/ExerciseLogCard.tsx`

**Interfaces:**
- Consumes: `getExerciseDetail({ presetId?, name? })`
- Produces: 이미지 확대 시 선택 운동의 정보 패널

- [x] **Step 1: 실패하는 조회 사용 테스트를 추가한다**

```ts
expect(getExerciseDetail({ presetId: 'deadlift', name: '데드리프트' })?.safetyCue)
  .toContain('척추');
```

- [x] **Step 2: 테스트가 실패하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/constants/exerciseDetails.test.ts`

Expected: 데드리프트 안전 문구가 없어 FAIL

- [x] **Step 3: 정보 패널과 호출 인자를 연결한다**

```tsx
<ExerciseImage source={imageSource} presetId={exercise.presetId} exerciseName={exercise.name} />
```

`ExerciseImage`는 `ImageViewing`의 오버레이 렌더링 API로 반투명 패널을 표시하고, 주·보조 타깃과 목적·안전 포인트를 출력한다. 기록 카드에서는 `exerciseName`을 넘겨 이름 조회를 사용한다.

- [x] **Step 4: 테스트가 통과하는지 확인한다**

Run: `pnpm --dir apps/daily-health test src/domain/constants/exerciseDetails.test.ts`

Expected: PASS

### Task 3: 회귀 검증

**Files:**
- Verify only

- [x] **Step 1: 도메인·앱 테스트를 실행한다**

Run: `pnpm --dir apps/daily-health test`

Expected: 모든 테스트 PASS

- [x] **Step 2: 타입 검사를 실행한다**

Run: `pnpm --dir apps/daily-health exec tsc --noEmit`

Expected: 오류 없음

- [x] **Step 3: Android 빌드·에뮬레이터를 확인한다**

Run: `pnpm --dir apps/daily-health android`

Expected: APK 설치와 앱 실행 성공
