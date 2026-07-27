# Daily Health AI Coach History Context Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** AI 운동 도우미가 동의한 최근 운동 기록과 대화 맥락을 근거로 프로그램 변경을 제안하게 한다.

**Architecture:** 앱 도메인 계층에서 현재 프로그램, 훈련 프로필, 최근 완료 세션, 대화를 최소 JSON으로 요약한다. 화면은 저장된 동의 상태를 확인한 뒤에만 이 요약으로 프롬프트를 만들고 기존 Tailscale 게이트웨이와 변경 JSON 파서를 사용한다.

**Tech Stack:** React Native, TypeScript, Vitest, `ProfileContext`, `WorkoutLogContext`, Tailscale HTTP API.

## Global Constraints

- 선택 프로그램의 완료 세션만 최신순으로 최대 6개 전송한다.
- 현재 화면의 최신 대화 8턴만 전송하고 대화는 저장하지 않는다.
- 체중, 체지방률, 안정시 심박, 웨어러블 지표, 세션·세트 자유 메모는 전송하지 않는다.
- 기록 공유는 명시적 동의가 필요하고 AI 화면에서 해제할 수 있다.
- 모델 응답은 기존 허용 JSON 계약만 파싱·적용한다.

---

### Task 1: 동의 상태와 최소 기록 요약

**Files:**
- Modify: `apps/daily-health/src/domain/entities/profile.ts`
- Modify: `apps/daily-health/src/domain/entities/profile.test.ts`
- Create: `apps/daily-health/src/domain/programCoach/coachContext.ts`
- Create: `apps/daily-health/src/domain/programCoach/coachContext.test.ts`

**Interfaces:** `BodyProfile.aiCoachHistorySharingEnabled: boolean`; `buildCoachContext(input: CoachContextInput): CoachContext`.

- [ ] **Step 1: Write failing tests**

```ts
expect(createEmptyProfile().aiCoachHistorySharingEnabled).toBe(false);
expect(hydrateBodyProfile(legacyProfile).aiCoachHistorySharingEnabled).toBe(false);
const context = buildCoachContext({ program, trainingProfile, sessions, conversation });
expect(context.recentSessions).toHaveLength(6);
expect(context.recentSessions.every((session) => session.status === 'completed')).toBe(true);
expect(JSON.stringify(context)).not.toContain('wearableMetrics');
expect(JSON.stringify(context)).not.toContain('private session note');
```

- [ ] **Step 2: Verify red**

Run: `pnpm --filter daily-health exec vitest run src/domain/entities/profile.test.ts src/domain/programCoach/coachContext.test.ts`

Expected: FAIL because the consent field and context builder do not exist.

- [ ] **Step 3: Implement the minimum model**

```ts
export const buildCoachContext = ({ program, trainingProfile, sessions, conversation }: CoachContextInput): CoachContext => ({
  program: serializeProgram(program),
  trainingProfile: serializeTrainingProfile(trainingProfile),
  recentSessions: sessions
    .filter((session) => session.programId === program.id && session.status === 'completed')
    .sort((left, right) => right.startedAt - left.startedAt)
    .slice(0, 6)
    .map(serializeSession),
  conversation: conversation.slice(-8),
});
```

`serializeSession` returns only date, day title, perceived intensity, exercise name, and target·actual weight/reps/status. It never spreads the source entity.

- [ ] **Step 4: Verify green and commit**

Run: `pnpm --filter daily-health exec vitest run src/domain/entities/profile.test.ts src/domain/programCoach/coachContext.test.ts`

Expected: PASS.

```bash
git add apps/daily-health/src/domain/entities/profile.ts apps/daily-health/src/domain/entities/profile.test.ts apps/daily-health/src/domain/programCoach/coachContext.ts apps/daily-health/src/domain/programCoach/coachContext.test.ts && git commit -m "feat(daily-health): summarize workout history for AI coach"
```

### Task 2: 동의가 필요한 코치 요청

**Files:**
- Modify: `apps/daily-health/src/domain/programCoach/buildCoachPrompt.ts`
- Modify: `apps/daily-health/src/domain/programCoach/buildCoachPrompt.test.ts`
- Create: `apps/daily-health/src/domain/programCoach/coachRequest.ts`
- Create: `apps/daily-health/src/domain/programCoach/coachRequest.test.ts`

**Interfaces:** `prepareCoachRequest(input): { kind: 'needs-history-sharing' } | { kind: 'ready'; prompt: string }`.

- [ ] **Step 1: Write failing tests**

```ts
expect(prepareCoachRequest({ historySharingEnabled: false, context, userMessage: '벤치를 바꾸고 싶어' }))
  .toEqual({ kind: 'needs-history-sharing' });
const request = prepareCoachRequest({ historySharingEnabled: true, context, userMessage: '벤치를 바꾸고 싶어' });
expect(request.kind).toBe('ready');
expect(request.kind === 'ready' && request.prompt).toContain('최근 수행 기록');
expect(request.kind === 'ready' && request.prompt).not.toContain('private session note');
```

- [ ] **Step 2: Verify red**

Run: `pnpm --filter daily-health exec vitest run src/domain/programCoach/buildCoachPrompt.test.ts src/domain/programCoach/coachRequest.test.ts`

Expected: FAIL because `prepareCoachRequest` and the context-aware prompt do not exist.

- [ ] **Step 3: Implement the request guard and prompt**

```ts
export const prepareCoachRequest = (input: CoachRequestInput): CoachRequest => {
  if (!input.historySharingEnabled) return { kind: 'needs-history-sharing' };
  return { kind: 'ready', prompt: buildCoachPrompt({ context: input.context, userMessage: input.userMessage }) };
};
```

The prompt serializes only `CoachContext`, includes the request contract, and tells the model to ask a question rather than invent performance facts.

- [ ] **Step 4: Verify green and commit**

Run: `pnpm --filter daily-health exec vitest run src/domain/programCoach/buildCoachPrompt.test.ts src/domain/programCoach/coachRequest.test.ts`

Expected: PASS.

```bash
git add apps/daily-health/src/domain/programCoach/buildCoachPrompt.ts apps/daily-health/src/domain/programCoach/buildCoachPrompt.test.ts apps/daily-health/src/domain/programCoach/coachRequest.ts apps/daily-health/src/domain/programCoach/coachRequest.test.ts && git commit -m "feat(daily-health): require consent for AI coach history"
```

### Task 3: AI 도우미 화면 연결

**Files:**
- Modify: `apps/daily-health/src/presentation/screens/ProgramCoachScreen.tsx`
- Modify: `apps/daily-health/src/domain/programCoach/coachRequest.test.ts`

**Interfaces:** consumes `useWorkoutLogContext().sessions`, `profile.aiCoachHistorySharingEnabled`, `buildCoachContext`, `prepareCoachRequest`, and `updateProfile`.

- [ ] **Step 1: Extend the failing request test**

```ts
const context = buildCoachContext({ program, trainingProfile, sessions, conversation: tenMessages });
expect(context.conversation).toEqual(tenMessages.slice(-8));
expect(prepareCoachRequest({ historySharingEnabled: false, context, userMessage: '질문' })).not.toHaveProperty('prompt');
```

- [ ] **Step 2: Verify red**

Run: `pnpm --filter daily-health exec vitest run src/domain/programCoach/coachRequest.test.ts`

Expected: FAIL until conversation limiting and the discriminated request result are implemented.

- [ ] **Step 3: Wire the UI**

```tsx
const { sessions } = useWorkoutLogContext();
const request = prepareCoachRequest({
  historySharingEnabled: profile.aiCoachHistorySharingEnabled,
  context: buildCoachContext({ program, trainingProfile: profile.trainingProfile, sessions, conversation }),
  userMessage: userText,
});
```

For `needs-history-sharing`, show an `Alert` naming the MacBook AI service and the transmitted fields. `동의하고 사용` persists `aiCoachHistorySharingEnabled: true` and retries the same question. Render a `Switch` labelled `최근 기록 분석 사용`; disable persists `false`, enable shows the same alert. No model request occurs before acceptance.

- [ ] **Step 4: Verify TypeScript and commit**

Run: `pnpm --filter daily-health exec vitest run src/domain/programCoach/coachContext.test.ts src/domain/programCoach/coachRequest.test.ts src/domain/programCoach/buildCoachPrompt.test.ts && pnpm --filter daily-health exec tsc --noEmit`

Expected: all selected tests PASS and TypeScript exits 0.

```bash
git add apps/daily-health/src/presentation/screens/ProgramCoachScreen.tsx apps/daily-health/src/domain/programCoach/coachRequest.test.ts && git commit -m "feat(daily-health): use workout history in AI coach"
```

### Task 4: Regression Verification

**Files:**
- Modify: `docs/superpowers/plans/2026-07-28-daily-health-ai-coach-history-context.md`

- [ ] **Step 1: Run the full test suite**

Run: `pnpm --filter daily-health test`

Expected: all tests PASS.

- [ ] **Step 2: Build Android debug APK**

Run: `./gradlew :app:assembleDebug` from `apps/daily-health/android`

Expected: `BUILD SUCCESSFUL`.

- [ ] **Step 3: Verify on a tailnet device**

Open `AI 운동 도우미`, ask a question while sharing is off, verify the consent alert precedes all requests, accept, verify the model receives and can reference completed history, disable the switch, and verify the guard returns.
