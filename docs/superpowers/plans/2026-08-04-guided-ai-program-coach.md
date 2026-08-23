# Guided AI Program Coach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the AI coach lead a short, tap-first conversation, then either modify the selected program or recommend a separate program without requiring long user prompts.

**Architecture:** Expand the coach JSON contract with selectable follow-up questions and explicit program operations. Keep the AI model responsible for choosing between modifying the selected program and recommending a template; keep all parsing, catalog validation, and program mutation deterministic in the app. The coach sheet renders choices as buttons and only exposes free text as an optional escape hatch.

**Tech Stack:** React Native, TypeScript, Vitest, `react-native-safe-area-context`, existing Tailscale coach gateway.

## Global Constraints

- The selected editing program is included in every AI request and remains the sole target of a modification proposal.
- The AI asks at most four follow-up questions before it returns a proposal, unless it identifies a safety issue.
- A recommendation creates a new program and never replaces or mutates the selected program.
- All AI-supplied exercise IDs must be validated against `getCoachExerciseCatalog()` before use.
- The coach remains usable with a one-tap start and option buttons; free text is optional.
- Preserve the existing consent gate before transmitting workout history and conversation context.

---

### Task 1: Parse the guided conversation contract

**Files:**
- Modify: `apps/daily-health/src/domain/programCoach/changeRequest.ts`
- Modify: `apps/daily-health/src/domain/programCoach/buildCoachPrompt.ts`
- Test: `apps/daily-health/src/domain/programCoach/changeRequest.test.ts`

**Interfaces:**
- Produces `CoachChoice { id: string; label: string }`.
- Extends question responses to `{ type: 'question'; question: string; options: CoachChoice[] }`.
- Produces an add operation `{ type: 'add'; dayTitle: string; presetId: string; sets: number; reps: number; restSeconds?: number }`.
- Keeps existing `partial`, `replace`, and `template` contracts compatible with stored tests.

- [ ] **Step 1: Write failing parser tests**

```ts
expect(parseCoachChangeRequest('{"type":"question","question":"우선순위는?","options":[{"id":"strength","label":"근력"},{"id":"volume","label":"볼륨"}]}')).toEqual({
  type: 'question',
  question: '우선순위는?',
  options: [{ id: 'strength', label: '근력' }, { id: 'volume', label: '볼륨' }],
});
```

- [ ] **Step 2: Run the targeted test and confirm the missing options contract fails**

Run: `pnpm --dir apps/daily-health test -- src/domain/programCoach/changeRequest.test.ts`

- [ ] **Step 3: Add minimal parser validation and prompt instructions**

```ts
const isChoice = (value: unknown): value is CoachChoice =>
  !!value && typeof value === 'object' && typeof (value as Record<string, unknown>).id === 'string' && typeof (value as Record<string, unknown>).label === 'string';
```

The prompt must require two to four concise options for question replies, explain the four-question limit, and ask the model to choose between a change proposal and a template recommendation after sufficient context.

- [ ] **Step 4: Re-run the targeted test and confirm it passes**

Run: `pnpm --dir apps/daily-health test -- src/domain/programCoach/changeRequest.test.ts`

### Task 2: Apply safe AI additions to the selected program

**Files:**
- Modify: `apps/daily-health/src/domain/programCoach/editingProgram.ts`
- Test: `apps/daily-health/src/domain/programCoach/editingProgram.test.ts`

**Interfaces:**
- Consumes parsed `{ type: 'add'; dayTitle; presetId; sets; reps; restSeconds? }` changes.
- `applyCoachChangeToDays(days, change, createExerciseId?)` returns a new day array and never mutates input.
- The appended exercise uses catalog name/image metadata, target reps for every set, zero starting weight, and the existing day title.

- [ ] **Step 1: Write a failing addition test**

```ts
const changed = applyCoachChangeToDays(days, {
  type: 'add', dayTitle: 'A', presetId: 'dumbbell-row', sets: 3, reps: 10, summary: '등 보조 운동 추가',
}, () => 'exercise_new');
expect(changed[0].exercises.at(-1)).toMatchObject({ id: 'exercise_new', presetId: 'dumbbell-row', sets: 3, reps: 10 });
```

- [ ] **Step 2: Run the targeted test and confirm it fails for the unsupported operation**

Run: `pnpm --dir apps/daily-health test -- src/domain/programCoach/editingProgram.test.ts`

- [ ] **Step 3: Implement catalog-backed append behavior**

Use the supplied ID factory (defaulting to `createId('exercise')`) and reject an unknown day title or catalog preset with an existing user-facing error.

- [ ] **Step 4: Re-run the targeted test and confirm it passes**

Run: `pnpm --dir apps/daily-health test -- src/domain/programCoach/editingProgram.test.ts`

### Task 3: Render the guided coach and apply its chosen outcome

**Files:**
- Modify: `apps/daily-health/src/presentation/components/ProgramCoachPanel.tsx`
- Modify: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx`

**Interfaces:**
- `ProgramCoachPanel` receives `onCreateRecommendedProgram(templateId: ProgramTemplateId): void` in addition to `onApplyDays`.
- On opening, the panel exposes `프로그램 점검 시작`; after consent it sends a bootstrap turn and renders AI choices as buttons.
- A selected option is appended to the conversation and sent as the next turn.
- A `template` proposal shows `새 프로그램 추가` and calls `onCreateRecommendedProgram`; partial, replace, and add proposals retain `적용` for the current editing program.

- [ ] **Step 1: Add a focused panel test or extract a pure choice-to-turn helper with a failing test**

```ts
expect(formatCoachChoiceTurn({ id: 'volume', label: '볼륨을 늘리고 싶어요' }))
  .toBe('선택: volume — 볼륨을 늘리고 싶어요');
```

- [ ] **Step 2: Run the targeted test and confirm it fails**

Run: `pnpm --dir apps/daily-health test -- src/presentation/components/ProgramCoachPanel.test.ts`

- [ ] **Step 3: Implement start, choice, and proposal UI states**

The sheet uses its existing scroll view, displays the question and option buttons above the optional text box, disables choices while waiting, and includes bottom safe-area padding. The program editor constructs a fresh template through `buildCoachProgramDraft(templateId, Date.now())` and calls its existing `createProgram` context method.

- [ ] **Step 4: Re-run the targeted test and full test suite**

Run: `pnpm --dir apps/daily-health test`

### Task 4: Type-check and verify on Android

**Files:**
- Verify: `apps/daily-health`

- [ ] **Step 1: Run TypeScript validation**

Run: `pnpm --dir apps/daily-health exec tsc --noEmit`

- [ ] **Step 2: Install and launch the debug app on the connected Android emulator**

Run: `pnpm --dir apps/daily-health android`

- [ ] **Step 3: Manually verify the guest flow**

Open Program Editor → AI coach; start the interview; choose options; verify an add/change proposal applies to the current editing program and a template proposal creates a separate program.
