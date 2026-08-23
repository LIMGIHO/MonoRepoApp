# 헬스독 저장 범위 경합 수정 구현 계획

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 인증 복원과 계정 전환 중 Strength Cycle 프로그램과 운동 기록이 서로 다른 사용자 범위로 갈라지는 문제를 막고 기존 TM 보존 수정을 검증한다.

**Architecture:** 애플리케이션 계층에 저장 사용자 범위 결정과 비동기 요청 유효성 판정을 담당하는 작은 모듈을 추가한다. 프로그램·운동 기록 컨텍스트는 인증이 확정된 뒤에만 저장소를 읽고, 공용 범위 규칙과 요청 가드를 사용해 이전 계정에서 늦게 완료된 결과를 폐기한다.

**Tech Stack:** TypeScript 5.8, React 19, React Native 0.79, Expo 53, Vitest 3, expo-sqlite

## Global Constraints

- 기존 고아 운동 기록 복구나 SQLite 데이터 마이그레이션을 추가하지 않는다.
- `local`과 Google 계정의 기존 데이터를 이동하거나 병합하지 않는다.
- 클라우드 스키마와 원격 데이터를 변경하지 않는다.
- 기존 작업 트리의 TM 관련 미커밋 수정과 다른 사용자 변경을 보존한다.
- 테스트를 먼저 작성하고 예상한 이유로 실패한 것을 확인한 뒤 최소 구현을 추가한다.

## 파일 구조

- Create: `apps/daily-health/src/application/storage/storageScope.ts` — 사용자 객체를 저장 범위로 변환하고 현재 비동기 로드 요청인지 판정한다.
- Create: `apps/daily-health/src/application/storage/storageScope.test.ts` — 범위 결정과 요청 무효화의 실제 동작을 검증한다.
- Create: `apps/daily-health/src/application/contexts/storageScopeIntegration.test.ts` — 두 컨텍스트가 같은 공용 정책과 인증 게이트를 사용하는지 검증한다.
- Modify: `apps/daily-health/src/application/contexts/ProgramContext.tsx` — 인증 게이트와 요청 가드를 프로그램 복원·시딩에 적용한다.
- Modify: `apps/daily-health/src/application/contexts/WorkoutLogContext.tsx` — 인증 게이트와 요청 가드를 운동 기록 복원에 적용한다.
- Verify only: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx` — 기존 미커밋 TM 보존 수정을 변경하지 않고 회귀 테스트로 확인한다.

---

### Task 1: 공용 저장 범위와 로드 요청 가드

**Files:**
- Create: `apps/daily-health/src/application/storage/storageScope.ts`
- Create: `apps/daily-health/src/application/storage/storageScope.test.ts`

**Interfaces:**
- Consumes: `{ id: string; provider: 'google' | 'guest' } | null`
- Produces: `resolveStorageUserScope(user): string`, `StorageLoadGuard#setScope(scope)`, `StorageLoadGuard#begin(scope)`, `StorageLoadGuard#invalidate()`

- [ ] **Step 1: 저장 범위와 요청 무효화의 실패 테스트 작성**

```ts
import { describe, expect, it } from 'vitest';

import { StorageLoadGuard, resolveStorageUserScope } from './storageScope';

describe('resolveStorageUserScope', () => {
  it('Google 사용자만 계정 ID 범위를 사용한다', () => {
    expect(resolveStorageUserScope({ id: 'google-user', provider: 'google' })).toBe('google-user');
    expect(resolveStorageUserScope({ id: 'guest-user', provider: 'guest' })).toBe('local');
    expect(resolveStorageUserScope(null)).toBe('local');
  });
});

describe('StorageLoadGuard', () => {
  it('사용자 범위가 바뀌면 이전 요청을 무효화한다', () => {
    const guard = new StorageLoadGuard();
    guard.setScope('local');
    const localRequest = guard.begin('local');

    guard.setScope('google-user');

    expect(localRequest.isCurrent()).toBe(false);
    expect(guard.begin('google-user').isCurrent()).toBe(true);
  });

  it('같은 범위의 새 요청이 이전 요청을 대체한다', () => {
    const guard = new StorageLoadGuard();
    guard.setScope('google-user');
    const first = guard.begin('google-user');
    const second = guard.begin('google-user');

    expect(first.isCurrent()).toBe(false);
    expect(second.isCurrent()).toBe(true);
  });

  it('명시적으로 무효화한 요청은 더 이상 현재 요청이 아니다', () => {
    const guard = new StorageLoadGuard();
    guard.setScope('google-user');
    const request = guard.begin('google-user');

    guard.invalidate();

    expect(request.isCurrent()).toBe(false);
  });
});
```

- [ ] **Step 2: 테스트가 모듈 부재로 실패하는지 확인**

Run: `cd apps/daily-health && pnpm exec vitest run src/application/storage/storageScope.test.ts --reporter=verbose`

Expected: FAIL with `Failed to load url ./storageScope`.

- [ ] **Step 3: 최소 공용 모듈 구현**

```ts
export type StorageScopeUser = {
  id: string;
  provider: 'google' | 'guest';
};

export const resolveStorageUserScope = (user: StorageScopeUser | null): string =>
  user?.provider === 'google' ? user.id : 'local';

export type StorageLoadRequest = {
  isCurrent: () => boolean;
};

export class StorageLoadGuard {
  private scope: string | null = null;
  private revision = 0;

  setScope(scope: string | null): void {
    if (this.scope === scope) return;
    this.scope = scope;
    this.revision += 1;
  }

  begin(scope: string): StorageLoadRequest {
    const revision = ++this.revision;
    return {
      isCurrent: () => this.scope === scope && this.revision === revision,
    };
  }

  invalidate(): void {
    this.revision += 1;
  }
}
```

- [ ] **Step 4: 공용 모듈 테스트 통과 확인**

Run: `cd apps/daily-health && pnpm exec vitest run src/application/storage/storageScope.test.ts --reporter=verbose`

Expected: 4 tests PASS.

- [ ] **Step 5: 공용 모듈 커밋**

```bash
git add apps/daily-health/src/application/storage/storageScope.ts \
  apps/daily-health/src/application/storage/storageScope.test.ts
git commit -m "fix(daily-health): 저장 사용자 범위 통일"
```

### Task 2: 프로그램 복원·시딩 인증 게이트

**Files:**
- Create: `apps/daily-health/src/application/contexts/storageScopeIntegration.test.ts`
- Modify: `apps/daily-health/src/application/contexts/ProgramContext.test.ts`
- Modify: `apps/daily-health/src/application/contexts/ProgramContext.tsx:246-309`

**Interfaces:**
- Consumes: `resolveStorageUserScope`, `StorageLoadGuard`, `AuthContext.initializing`
- Produces: 인증 확정 후에만 실행되고 계정 전환 시 오래된 결과를 버리는 `reloadPrograms(): Promise<void>`

- [ ] **Step 1: 프로그램 컨텍스트 통합 실패 테스트 작성**

```ts
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const programContext = readFileSync('src/application/contexts/ProgramContext.tsx', 'utf8');

describe('프로그램 저장 범위', () => {
  it('인증 초기화 중에는 프로그램 복원과 스타터 시딩을 시작하지 않는다', () => {
    expect(programContext).toContain('const { user, initializing } = useAuthContext()');
    expect(programContext).toContain('const activeStorageScope = initializing ? null : storageUserId');
    expect(programContext).toMatch(/if \(!activeStorageScope\) \{\s*return;\s*\}/);
  });

  it('프로그램 복원 결과를 반영하기 전에 현재 요청인지 확인한다', () => {
    expect(programContext).toContain("from '../storage/storageScope'");
    expect(programContext).toContain('new StorageLoadGuard()');
    expect(programContext).toContain('request.isCurrent()');
    expect(programContext).toContain('reloadQueueRef');
  });
});
```

`ProgramContext.test.ts`의 기존 시딩 검증은 직렬 실행으로 바뀐 정책을 검사하도록 다음과 같이 교체한다.

```ts
describe('스타터 프로그램 시딩', () => {
  it('프로그램 복원과 시딩을 직렬화해 동시에 두 번 시딩하지 않는다', () => {
    expect(context).toContain('reloadQueueRef');
  });
});
```

- [ ] **Step 2: 기존 코드가 인증 게이트와 요청 가드를 사용하지 않아 실패하는지 확인**

Run: `cd apps/daily-health && pnpm exec vitest run src/application/contexts/storageScopeIntegration.test.ts --reporter=verbose`

Expected: 2 tests FAIL because `initializing`, `activeStorageScope`, and `StorageLoadGuard` are absent.

- [ ] **Step 3: ProgramContext에 공용 범위와 요청 가드 적용**

```ts
const { user, initializing } = useAuthContext();
const storageUserId = resolveStorageUserScope(user);
const activeStorageScope = initializing ? null : storageUserId;
const loadGuardRef = React.useRef<StorageLoadGuard | null>(null);
if (!loadGuardRef.current) {
  loadGuardRef.current = new StorageLoadGuard();
}
const reloadQueueRef = React.useRef<Promise<void>>(Promise.resolve());

const reloadPrograms = useCallback((): Promise<void> => {
  if (!activeStorageScope) {
    return Promise.resolve();
  }

  const request = loadGuardRef.current!.begin(activeStorageScope);
  const operation = reloadQueueRef.current.then(async () => {
    if (!request.isCurrent()) return;
    AppStorage.init();
    const stored = await AppStorage.getPrograms(activeStorageScope);
    if (!request.isCurrent()) return;

    if (stored.length === 0) {
      const starter = createFiveThreeOneFslStarterProgram({
        now: Date.now(),
        settings: DEFAULT_SETTINGS,
        createId,
      });
      await AppStorage.saveProgram(starter, activeStorageScope);
      if (!request.isCurrent()) return;
      setPrograms([starter]);
      return;
    }

    const refreshed = dedupeById(stored).map((program) =>
      refreshStrengthCyclePresentation(refreshStrongLiftsFiveByFiveNotes(withDefaultFlag(program)))
    );
    const { keep, deleteIds } = planDefaultProgramCleanup(refreshed);

    for (const program of keep) {
      const original = stored.find((candidate) => candidate.id === program.id);
      if (original && program !== original) {
        await AppStorage.saveProgram(program, activeStorageScope);
        if (!request.isCurrent()) return;
      }
    }

    for (const programId of deleteIds) {
      await AppStorage.deleteProgram(programId, activeStorageScope);
      if (!request.isCurrent()) return;
    }

    setPrograms(keep);
  });

  reloadQueueRef.current = operation.catch(() => undefined);
  return operation;
}, [activeStorageScope]);

useEffect(() => {
  const guard = loadGuardRef.current!;
  guard.setScope(activeStorageScope);
  if (!activeStorageScope) {
    return () => guard.invalidate();
  }
  reloadPrograms().catch(console.error);
  return () => guard.invalidate();
}, [activeStorageScope, reloadPrograms]);
```

기존 `seedingRef`는 제거한다. 모든 복원·시딩·정리 작업이 `reloadQueueRef`에서 직렬 실행되므로 계정 전환 중 시작된 새 범위 로드는 이전 DB 작업이 끝난 뒤 실행되고, 이전 요청은 `request.isCurrent()`에서 중단된다.

동기화 콜백은 인증이 확정된 동안만 등록한다.

```ts
useEffect(() => {
  if (!activeStorageScope) return;
  SyncService.onProgramsSynced = reloadPrograms;
  return () => {
    if (SyncService.onProgramsSynced === reloadPrograms) {
      SyncService.onProgramsSynced = null;
    }
  };
}, [activeStorageScope, reloadPrograms]);
```

프로그램 쓰기 콜백은 `activeStorageScope`가 있을 때만 SQLite를 변경한다.

```ts
if (activeStorageScope) {
  AppStorage.saveProgram(program, activeStorageScope).catch(console.error);
}

if (activeStorageScope) {
  AppStorage.saveProgram(updatedProgram, activeStorageScope).catch(console.error);
}

if (activeStorageScope) {
  AppStorage.deleteProgram(programId, activeStorageScope).catch(console.error);
}
```

각 `useCallback` 의존성 배열에서 `storageUserId`를 `activeStorageScope`로 교체한다.

- [ ] **Step 4: 프로그램 통합 테스트와 기존 프로그램 테스트 통과 확인**

Run: `cd apps/daily-health && pnpm exec vitest run src/application/contexts/storageScopeIntegration.test.ts src/application/contexts/ProgramContext.test.ts src/domain/programDefaults.test.ts --reporter=verbose`

Expected: 모든 테스트 PASS.

- [ ] **Step 5: 프로그램 컨텍스트 변경 커밋**

```bash
git add apps/daily-health/src/application/contexts/ProgramContext.tsx \
  apps/daily-health/src/application/contexts/ProgramContext.test.ts \
  apps/daily-health/src/application/contexts/storageScopeIntegration.test.ts
git commit -m "fix(daily-health): 인증 후 프로그램 복원"
```

### Task 3: 운동 기록 복원 인증 게이트

**Files:**
- Modify: `apps/daily-health/src/application/contexts/storageScopeIntegration.test.ts`
- Modify: `apps/daily-health/src/application/contexts/WorkoutLogContext.tsx:243-262`

**Interfaces:**
- Consumes: `resolveStorageUserScope`, `StorageLoadGuard`, `AuthContext.initializing`
- Produces: 프로그램과 같은 사용자 범위에서만 복원·저장하는 운동 기록 컨텍스트

- [ ] **Step 1: 운동 기록 컨텍스트 통합 실패 테스트 추가**

```ts
const workoutContext = readFileSync('src/application/contexts/WorkoutLogContext.tsx', 'utf8');

describe('운동 기록 저장 범위', () => {
  it('프로그램과 동일한 공용 사용자 범위를 사용한다', () => {
    expect(workoutContext).toContain('resolveStorageUserScope(user)');
    expect(workoutContext).not.toContain("user?.id ?? 'local'");
  });

  it('인증 초기화 중에는 기록을 복원하지 않고 오래된 결과를 폐기한다', () => {
    expect(workoutContext).toContain('const { user, initializing } = useAuthContext()');
    expect(workoutContext).toContain('const activeStorageScope = initializing ? null : storageUserId');
    expect(workoutContext).toContain('new StorageLoadGuard()');
    expect(workoutContext).toContain('request.isCurrent()');
  });
});
```

- [ ] **Step 2: 현재 WorkoutLogContext가 공용 범위와 인증 게이트를 사용하지 않아 실패하는지 확인**

Run: `cd apps/daily-health && pnpm exec vitest run src/application/contexts/storageScopeIntegration.test.ts --reporter=verbose`

Expected: 새 운동 기록 테스트 2개 FAIL.

- [ ] **Step 3: WorkoutLogContext에 동일한 인증 게이트와 요청 가드 적용**

```ts
const { user, initializing } = useAuthContext();
const storageUserId = resolveStorageUserScope(user);
const activeStorageScope = initializing ? null : storageUserId;
const loadGuardRef = React.useRef<StorageLoadGuard | null>(null);
if (!loadGuardRef.current) {
  loadGuardRef.current = new StorageLoadGuard();
}

const reloadSessions = useCallback(async () => {
  if (!activeStorageScope) return;
  const request = loadGuardRef.current!.begin(activeStorageScope);
  AppStorage.init();
  if (!request.isCurrent()) return;
  const stored = await AppStorage.getWorkoutSessions(activeStorageScope);
  if (!request.isCurrent()) return;
  setSessions(sortSessionsByStartedAt(stored.map(normalizeSession)));
}, [activeStorageScope]);
```

복원 효과는 인증 범위를 가드에 설정하고 정리 시 요청을 무효화한다.

```ts
useEffect(() => {
  const guard = loadGuardRef.current!;
  guard.setScope(activeStorageScope);
  if (!activeStorageScope) {
    return () => guard.invalidate();
  }
  reloadSessions().catch(console.error);
  return () => guard.invalidate();
}, [activeStorageScope, reloadSessions]);
```

저장·삭제 콜백은 인증이 확정되지 않았을 때 SQLite 쓰기를 생략한다.

```ts
const saveSession = useCallback(async (session: WorkoutSessionLog) => {
  if (!activeStorageScope) return;
  await AppStorage.saveWorkoutSession(session, activeStorageScope).catch(console.error);
}, [activeStorageScope]);

const clearSessions = useCallback(() => {
  setSessions([]);
  if (activeStorageScope) {
    AppStorage.clearWorkoutSessions(activeStorageScope).catch(console.error);
  }
}, [activeStorageScope]);

const deleteSessionById = useCallback((sessionId: string) => {
  setSessions((current) => current.filter((session) => session.id !== sessionId));
  if (!activeStorageScope) return;
  (async () => {
    try {
      await AppStorage.deleteWorkoutSession(sessionId, activeStorageScope);
      await syncWorkoutLogs();
    } catch (error) {
      console.error('[WorkoutLog] Failed to delete/sync workout session:', error);
    }
  })();
}, [activeStorageScope, syncWorkoutLogs]);
```

- [ ] **Step 4: 저장 범위 통합 테스트 통과 확인**

Run: `cd apps/daily-health && pnpm exec vitest run src/application/storage/storageScope.test.ts src/application/contexts/storageScopeIntegration.test.ts --reporter=verbose`

Expected: 모든 테스트 PASS.

- [ ] **Step 5: 운동 기록 컨텍스트 변경 커밋**

```bash
git add apps/daily-health/src/application/contexts/WorkoutLogContext.tsx \
  apps/daily-health/src/application/contexts/storageScopeIntegration.test.ts
git commit -m "fix(daily-health): 인증 후 운동 기록 복원"
```

### Task 4: TM 보존과 전체 회귀 검증

**Files:**
- Verify only: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.tsx:465-490,1233-1259`
- Verify only: `apps/daily-health/src/presentation/screens/ProgramEditorScreen.test.ts`
- Verify only: `apps/daily-health/src/presentation/components/FiveThreeOneSetupModal.tsx`
- Verify only: `apps/daily-health/src/presentation/components/FiveThreeOneSetupModal.test.ts`

**Interfaces:**
- Consumes: 현재 작업 트리에 이미 존재하는 최신 updater 기반 프로그램 저장과 5/3/1 프로토콜 메타데이터 보존
- Produces: 새 저장 범위 수정과 기존 TM 수정이 함께 동작한다는 검증 결과

- [ ] **Step 1: TM 회귀 테스트를 단독 실행**

Run: `cd apps/daily-health && pnpm exec vitest run src/presentation/screens/ProgramEditorScreen.test.ts src/presentation/components/FiveThreeOneSetupModal.test.ts --reporter=verbose`

Expected: `TM을 저장한 직후 일반 저장해도 최신 프로토콜을 덮어쓰지 않는다`를 포함해 모두 PASS.

- [ ] **Step 2: TypeScript 타입 검사 실행**

Run: `cd apps/daily-health && pnpm exec tsc --noEmit`

Expected: exit code 0, no TypeScript errors.

- [ ] **Step 3: daily-health 전체 테스트 실행**

Run: `cd apps/daily-health && pnpm test`

Expected: 모든 테스트 PASS, 신규 unhandled rejection 없음.

- [ ] **Step 4: 변경 범위와 마이그레이션 부재 확인**

Run: `git diff --check && git status --short && git diff -- apps/daily-health/src/application/storage apps/daily-health/src/application/contexts/ProgramContext.tsx apps/daily-health/src/application/contexts/WorkoutLogContext.tsx`

Expected: 공백 오류 없음. SQLite 스키마·`AppStorage`·Supabase 파일 변경 없음. 기존 사용자 변경은 그대로 유지됨.

- [ ] **Step 5: 최종 수정 커밋**

새 변경이 남아 있을 때만 해당 파일을 명시적으로 추가한다. 기존 TM 미커밋 파일은 사용자 변경이므로 자동으로 포함하지 않는다.

```bash
git add apps/daily-health/src/application/storage/storageScope.ts \
  apps/daily-health/src/application/storage/storageScope.test.ts \
  apps/daily-health/src/application/contexts/storageScopeIntegration.test.ts \
  apps/daily-health/src/application/contexts/ProgramContext.tsx \
  apps/daily-health/src/application/contexts/WorkoutLogContext.tsx
git commit -m "fix(daily-health): 프로그램과 기록 저장 범위 경합 방지"
```
