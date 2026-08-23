# Health Dog 모래시계 및 기록 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (- [ ]) syntax for tracking.

**Goal:** 로그인 없이 사용할 수 있고 라운드별 로컬 이력과 달력 조회를 제공하는 모래시계를 Health Dog에 추가한다.

**Architecture:** 모래시계는 앱 내부의 순수 상태 머신·방향 판정·SQLite 저장소·화면 계층으로 나눈다. HourglassRun과 HourglassEvent만 영속화하며, 실행 중 타이머 상태는 별도 저장해 복원한다. 시작 모드와 인증 복원은 독립 컨텍스트로 관리해 타이머 경로가 인증 복원을 기다리지 않게 한다.

**Tech Stack:** Expo 53, React Native 0.79, TypeScript, Vitest, expo-sqlite, AsyncStorage, expo-av, expo-keep-awake, expo-notifications, expo-sensors, expo-secure-store.

## Global Constraints

- 모래시계 기록은 기기 로컬 SQLite 전용이며 계정 ID·게스트 ID·클라우드 동기화 정보를 저장하지 않는다.
  - "기기 로컬"은 **우리 서버(Supabase)에 올리지 않는다**는 뜻이다. 안드로이드 자동 백업(Auto Backup)은 기본으로 켜져 있어 앱 데이터가 사용자의 구글 드라이브 숨김 영역에 백업되고 기기 변경 시 복원된다. `daily-health.db` 한 파일에 운동 프로그램·기록이 함께 들어 있어 백업을 끄면 그쪽까지 함께 잃으므로, 백업은 안드로이드 기본값(`allowBackup="true"`)을 그대로 둔다. (2026-08-09 확인)
- 자정을 넘는 라운드는 startedAt의 로컬 날짜에만 집계한다.
- 타이머 경과 시간은 틱 누적값이 아니라 절대 종료 시각으로 계산한다.
- 센서·알림 권한이 없어도 버튼 기반 타이머는 모두 동작한다.
- 외부 시간·저장소·센서·알림 의존성은 교체 가능한 인터페이스로 감싼다.
- 기존 미추적 개인 설정과 문서는 변경하거나 커밋하지 않는다.

---

## File Structure

- src/domain/hourglass/*: 라운드·이벤트 모델, 타이머 전이, 방향 판정, 날짜별 집계.
- src/infrastructure/hourglass/*: SQLite, 실행 상태, Expo 센서·알림·소리·SecureStore 어댑터.
- src/application/hourglass/*: 저장소와 게이트웨이를 조합하는 서비스와 컨텍스트.
- src/application/contexts/StartModeContext.tsx: 시작 모드와 초기 라우팅 결정.
- src/presentation/components/calendar/*: 운동 기록과 모래시계가 함께 쓰는 월/주 달력.
- src/presentation/screens/*Hourglass*.tsx, StartModeScreen.tsx: 시작 선택·타이머·기록 UI.
- App.tsx, navigation/types.ts, AuthContext.tsx: 두 사용자 흐름의 라우팅과 복원.

### Task 1: 플랫폼 의존성 및 라우팅 골격

**Files:**
- Modify: apps/daily-health/package.json
- Modify: pnpm-lock.yaml
- Modify: apps/daily-health/app.config.js
- Modify: apps/daily-health/src/presentation/navigation/types.ts
- Test: apps/daily-health/App.test.ts

**Consumes:** 기존 Expo 53 설정과 RootStackParamList.
**Produces:** StartMode, Hourglass, HourglassHistory, HourglassRunDetail 라우트와 Expo 알림·센서·보안 저장소 의존성.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
expect(appSource).toContain('name="StartMode"');
expect(appSource).toContain('name="Hourglass"');
expect(packageJson.dependencies['expo-notifications']).toBeDefined();
expect(packageJson.dependencies['expo-sensors']).toBeDefined();
expect(packageJson.dependencies['expo-secure-store']).toBeDefined();
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- App.test.ts

Expected: 새 라우트·Expo 의존성이 없다는 assertion failure.

- [ ] **Step 3: 최소 구현**

~~~bash
pnpm --filter daily-health exec expo install expo-notifications expo-sensors expo-secure-store
~~~

~~~ts
export type RootStackParamList = {
  StartMode: undefined;
  Hourglass: undefined;
  HourglassHistory: undefined;
  HourglassRunDetail: { runId: string };
  MainTabs: undefined;
  // existing routes remain
};
~~~

app.config.js에 expo-notifications 플러그인을 추가하고 Android 완료 알림 채널 생성이 가능한 설정을 보존한다. 추적 제외된 app.json은 추가하지 않는다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- App.test.ts

Expected: PASS.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/package.json pnpm-lock.yaml apps/daily-health/app.config.js apps/daily-health/src/presentation/navigation/types.ts apps/daily-health/App.test.ts
git commit -m "chore(daily-health): add hourglass platform dependencies"
~~~

### Task 2: 순수 타이머 상태 머신

**Files:**
- Create: apps/daily-health/src/domain/hourglass/types.ts
- Create: apps/daily-health/src/domain/hourglass/timerMachine.ts
- Test: apps/daily-health/src/domain/hourglass/timerMachine.test.ts

**Consumes:** 호출자가 주입하는 now 밀리초.
**Produces:** TimerState, TimerCommand, transitionTimer, remainingMsAt.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
it('일시정지 뒤 재개할 때 남은 시간을 기준으로 종료 시각을 만든다', () => {
  const running = transitionTimer(idle(180_000), { type: 'start', now: 1_000, runId: 'run-1' });
  const paused = transitionTimer(running, { type: 'pause', now: 31_000 });
  expect(paused).toMatchObject({ status: 'paused', remainingMs: 150_000 });
  expect(transitionTimer(paused, { type: 'resume', now: 60_000 })).toMatchObject({
    status: 'running', endAt: 210_000,
  });
});
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/domain/hourglass/timerMachine.test.ts

Expected: FAIL because the module does not exist.

- [ ] **Step 3: 최소 구현**

~~~ts
export type TimerState =
  | { status: 'idle'; configuredDurationMs: number }
  | { status: 'running'; configuredDurationMs: number; runId: string; endAt: number }
  | { status: 'paused'; configuredDurationMs: number; runId: string; remainingMs: number }
  | { status: 'completed'; configuredDurationMs: number; runId: string };

export const remainingMsAt = (state: TimerState, now: number): number =>
  state.status === 'running' ? Math.max(0, state.endAt - now) :
  state.status === 'paused' ? state.remainingMs : 0;
~~~

start, pause, resume, reset, restart, completeIfElapsed, setConfiguredDuration을 명시적으로 전이한다. 진행 중·일시정지 중에는 현재 라운드의 계획 시간이 바뀌지 않는다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- src/domain/hourglass/timerMachine.test.ts

Expected: PASS; 시작·일시정지·재개·초기화·재시작·완료·시간 변경·절대 시간 경과가 통과.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/domain/hourglass
git commit -m "feat(daily-health): add hourglass timer state machine"
~~~

### Task 3: 라운드·이벤트·센서 도메인

**Files:**
- Create: apps/daily-health/src/domain/hourglass/history.ts
- Test: apps/daily-health/src/domain/hourglass/history.test.ts
- Create: apps/daily-health/src/domain/hourglass/flipDetector.ts
- Test: apps/daily-health/src/domain/hourglass/flipDetector.test.ts

**Consumes:** 중력 벡터 x, y, z, observedAt 및 안정화 500ms·쿨다운 1000ms 설정.
**Produces:** HourglassRun, HourglassEvent, isCompletedRun, summarizeRunsByDate, createFlipDetector.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
expect(isCompletedRun({ plannedDurationMs: 180_000, activeElapsedMs: 180_000 })).toBe(true);
expect(summarizeRunsByDate([crossMidnightRun])).toHaveProperty('2026-08-08');
expect(detector.push({ x: 0, y: -0.95, z: 0.1, observedAt: 1499 })).toBeNull();
expect(detector.push({ x: 0, y: -0.95, z: 0.1, observedAt: 1500 })).toBe('vertical_inversion');
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/domain/hourglass/history.test.ts src/domain/hourglass/flipDetector.test.ts

Expected: FAIL because model and detector modules do not exist.

- [ ] **Step 3: 최소 구현**

~~~ts
export type HourglassRun = {
  id: string;
  plannedDurationMs: number;
  startedAt: number;
  endedAt: number | null;
  activeElapsedMs: number;
  startTrigger: 'button' | 'vertical_inversion' | 'face_flip';
};

export type HourglassEvent = {
  id: string;
  runId: string;
  occurredAt: number;
  type: 'start' | 'pause' | 'resume' | 'complete' | 'reset' | 'restart' | 'exit';
  trigger: 'button' | 'vertical_inversion' | 'face_flip' | 'system';
  remainingMs: number;
};
~~~

날짜 집계는 startedAt의 로컬 날짜만 사용한다. 센서 판정은 기준 방향과 동일한 입력, 안정화 전 입력, 쿨다운 중 입력을 무시하고 물리 입력당 하나의 trigger만 반환한다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- src/domain/hourglass/history.test.ts src/domain/hourglass/flipDetector.test.ts

Expected: PASS; 자정·완료·재시작·초기화 집계와 오감지 방지 규칙이 통과.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/domain/hourglass
git commit -m "feat(daily-health): model hourglass runs and flips"
~~~

### Task 4: SQLite 이력 및 실행 상태 저장

**Files:**
- Modify: apps/daily-health/src/infrastructure/storage/appStorage.ts
- Modify: apps/daily-health/src/infrastructure/storage/appStorage.test.ts
- Create: apps/daily-health/src/infrastructure/hourglass/hourglassRepository.ts
- Test: apps/daily-health/src/infrastructure/hourglass/hourglassRepository.test.ts
- Create: apps/daily-health/src/infrastructure/hourglass/timerStateStore.ts

**Consumes:** HourglassRun과 HourglassEvent.
**Produces:** createRun, appendEvent, finishRun, getRunsInRange, getRun, deleteRun, clearRuns 및 load/save/clear 실행 상태 API.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
await repository.createRun(run);
await repository.appendEvent(startEvent);
await repository.finishRun(run.id, { endedAt: 181_000, activeElapsedMs: 180_000 });
expect(database.runAsync).toHaveBeenCalledWith(expect.stringContaining('hourglass_runs'), expect.any(Array));
expect(await repository.getRunsInRange('2026-08-08', '2026-08-08')).toEqual([expect.objectContaining({ id: run.id })]);
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/infrastructure/hourglass/hourglassRepository.test.ts

Expected: FAIL because repository and tables do not exist.

- [ ] **Step 3: 최소 구현**

~~~sql
CREATE TABLE IF NOT EXISTS hourglass_runs (
  id TEXT PRIMARY KEY NOT NULL,
  startedAt INTEGER NOT NULL,
  endedAt INTEGER,
  plannedDurationMs INTEGER NOT NULL,
  activeElapsedMs INTEGER NOT NULL,
  startTrigger TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_hourglass_runs_startedAt ON hourglass_runs(startedAt);
CREATE TABLE IF NOT EXISTS hourglass_events (
  id TEXT PRIMARY KEY NOT NULL,
  runId TEXT NOT NULL,
  occurredAt INTEGER NOT NULL,
  type TEXT NOT NULL,
  trigger TEXT NOT NULL,
  remainingMs INTEGER NOT NULL,
  FOREIGN KEY(runId) REFERENCES hourglass_runs(id) ON DELETE CASCADE
);
~~~

새 테이블은 기존 운동 동기화 대상에 넣지 않는다. 실행 상태는 별도 AsyncStorage 키에 JSON으로 저장한다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- src/infrastructure/hourglass/hourglassRepository.test.ts src/infrastructure/storage/appStorage.test.ts

Expected: PASS; 범위 조회·이벤트 연결·단건/전체 삭제·기존 저장소 회귀가 통과.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/infrastructure/storage/appStorage.ts apps/daily-health/src/infrastructure/storage/appStorage.test.ts apps/daily-health/src/infrastructure/hourglass
git commit -m "feat(daily-health): persist hourglass history locally"
~~~

### Task 5: 시작 모드·고정 게스트·인증 복원

**Files:**
- Create: apps/daily-health/src/application/startMode/initialRoute.ts
- Test: apps/daily-health/src/application/startMode/initialRoute.test.ts
- Create: apps/daily-health/src/application/contexts/StartModeContext.tsx
- Modify: apps/daily-health/src/application/contexts/AuthContext.tsx
- Modify: apps/daily-health/src/presentation/screens/LoginScreen.tsx
- Create: apps/daily-health/src/infrastructure/auth/secureGoogleTokenStore.ts

**Consumes:** Supabase getSession, Firebase 현재 인증, Expo SecureStore.
**Produces:** StartMode, resolveInitialRoute, AuthStatus, 지속 가능한 enterGuest.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
expect(resolveInitialRoute({ startMode: 'timer', authStatus: 'initializing' })).toBe('hourglass');
expect(resolveInitialRoute({ startMode: null, authStatus: 'google' })).toBe('workout');
expect(resolveInitialRoute({ startMode: 'workout', authStatus: 'signedOut' })).toBe('startMode');
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/application/startMode/initialRoute.test.ts

Expected: FAIL because resolver module does not exist.

- [ ] **Step 3: 최소 구현**

~~~ts
export type AuthStatus = 'initializing' | 'signedOut' | 'guest' | 'google';
export const resolveInitialRoute = ({ startMode, authStatus }: InitialRouteInput): InitialRoute => {
  if (startMode === 'timer') return 'hourglass';
  if (authStatus === 'initializing') return 'loading';
  if (startMode === 'workout' && (authStatus === 'google' || authStatus === 'guest')) return 'workout';
  return authStatus === 'google' ? 'workout' : 'startMode';
};
~~~

게스트 ID는 한 번만 생성해 daily-health/guest-id 키에 저장하고, 저장 실패 시 진입을 취소한다. Google refresh token은 기존 SQLite preference에서 SecureStore로 옮긴 뒤 기존 키를 지운다. LoginScreen의 인증 완료 처리는 AuthContext 명령으로 이동한다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- src/application/startMode/initialRoute.test.ts

Expected: PASS; timer 즉시 진입·Google/게스트 복원·복원 실패 선택 화면 규칙이 통과.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/application/startMode apps/daily-health/src/application/contexts/StartModeContext.tsx apps/daily-health/src/application/contexts/AuthContext.tsx apps/daily-health/src/presentation/screens/LoginScreen.tsx apps/daily-health/src/infrastructure/auth
git commit -m "feat(daily-health): restore start mode and auth"
~~~

### Task 6: 타이머 서비스와 Expo 게이트웨이

**Files:**
- Create: apps/daily-health/src/application/hourglass/HourglassService.ts
- Test: apps/daily-health/src/application/hourglass/HourglassService.test.ts
- Create: apps/daily-health/src/application/contexts/HourglassContext.tsx
- Create: apps/daily-health/src/infrastructure/hourglass/expoNotificationGateway.ts
- Create: apps/daily-health/src/infrastructure/hourglass/expoFeedbackGateway.ts
- Create: apps/daily-health/src/infrastructure/hourglass/expoMotionGateway.ts

**Consumes:** timer machine, repository, state store, clock, notification, feedback, motion interfaces.
**Produces:** start, pause, resume, reset, restart, completeIfElapsed, restore commands and HourglassContext.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
await service.start(180_000, 'button');
expect(repository.createRun).toHaveBeenCalledOnce();
expect(notifications.scheduleEnd).toHaveBeenCalledWith(expect.any(Number));
await service.restart('face_flip');
expect(notifications.cancelEnd).toHaveBeenCalledOnce();
expect(repository.appendEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'restart' }));
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/application/hourglass/HourglassService.test.ts

Expected: FAIL because service and gateway contracts do not exist.

- [ ] **Step 3: 최소 구현**

~~~ts
export interface NotificationGateway {
  scheduleEnd(endAt: number): Promise<void>;
  cancelEnd(): Promise<void>;
}
export interface FeedbackGateway {
  confirmFlip(): Promise<void>;
  notifyComplete(): Promise<void>;
}
~~~

명령마다 라운드·이벤트·실행 상태를 저장하고, 저장 실패 시 타이머 상태를 유지한 채 오류를 한 번 노출한다. 전면 완료는 expo-av와 진동, 백그라운드는 예약 로컬 알림을 사용한다. 센서 실패는 motion gateway만 비활성화한다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- src/application/hourglass/HourglassService.test.ts

Expected: PASS; 알림 취소·재예약, 라운드 이벤트, 재시작, 앱 재실행 복원이 통과.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/application/hourglass apps/daily-health/src/application/contexts/HourglassContext.tsx apps/daily-health/src/infrastructure/hourglass
git commit -m "feat(daily-health): orchestrate hourglass effects"
~~~

### Task 7: 시작 선택·모래시계 UI·라우팅

**Files:**
- Create: apps/daily-health/src/presentation/screens/StartModeScreen.tsx
- Create: apps/daily-health/src/presentation/screens/HourglassScreen.tsx
- Create: apps/daily-health/src/presentation/screens/hourglass/TimePicker.tsx
- Create: apps/daily-health/src/presentation/screens/hourglass/HourglassControls.tsx
- Modify: apps/daily-health/App.tsx
- Modify: apps/daily-health/src/presentation/screens/program-list/ProgramListScreen.tsx
- Modify: apps/daily-health/src/presentation/screens/ProfileSettingsScreen.tsx
- Test: apps/daily-health/App.test.ts

**Consumes:** StartModeContext, AuthContext, HourglassContext.
**Produces:** 타이머와 운동 관리의 독립 라우팅, 시작 화면 복귀 진입점.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
expect(appSource).toContain('StartModeScreen');
expect(appSource).toContain('HourglassScreen');
expect(programListSource).toContain('시작 화면');
expect(profileSource).toContain('시작 화면');
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- App.test.ts

Expected: FAIL because screens are not connected.

- [ ] **Step 3: 최소 구현**

~~~tsx
const route = useInitialRoute();
if (route === 'hourglass') return <HourglassStackNavigator />;
if (route === 'workout') return <WorkoutAppProviders><MainTabNavigator /></WorkoutAppProviders>;
return <StartModeScreen />;
~~~

HourglassScreen은 시간 선택기, 남은 시간, 시작/일시정지/재개/초기화/재시작, 시작 화면·달력 버튼과 소리·진동·물리 입력·화면 켜짐 설정을 제공한다. 운동 provider는 workout 경로에서만 마운트한다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- App.test.ts

Expected: PASS; 두 진입 경로와 시작 화면 복귀 진입점이 검증된다.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/App.tsx apps/daily-health/src/presentation/screens/StartModeScreen.tsx apps/daily-health/src/presentation/screens/HourglassScreen.tsx apps/daily-health/src/presentation/screens/hourglass apps/daily-health/src/presentation/screens/program-list/ProgramListScreen.tsx apps/daily-health/src/presentation/screens/ProfileSettingsScreen.tsx apps/daily-health/App.test.ts
git commit -m "feat(daily-health): add public hourglass entry flow"
~~~

### Task 8: 공용 달력과 라운드 기록 UI

**Files:**
- Create: apps/daily-health/src/presentation/components/calendar/calendarMath.ts
- Test: apps/daily-health/src/presentation/components/calendar/calendarMath.test.ts
- Create: apps/daily-health/src/presentation/components/calendar/CalendarGrid.tsx
- Modify: apps/daily-health/src/presentation/screens/RecordHistoryScreen.tsx
- Create: apps/daily-health/src/presentation/screens/HourglassHistoryScreen.tsx
- Create: apps/daily-health/src/presentation/screens/HourglassRunDetailScreen.tsx

**Consumes:** 라운드 저장소와 운동 기록의 날짜별 표시 데이터.
**Produces:** CalendarGrid와 월/주 달력 수학, 라운드 목록·상세·삭제 화면.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
expect(formatLocalDateKey(new Date('2026-08-08T23:59:00+09:00').getTime())).toBe('2026-08-08');
expect(buildMonthMatrix(createUtcDate(2026, 7, 1))).toHaveLength(6);
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/presentation/components/calendar/calendarMath.test.ts

Expected: FAIL because common calendar utilities do not exist.

- [ ] **Step 3: 최소 구현**

~~~tsx
<CalendarGrid
  mode={calendarMode}
  focusedDate={focusedDate}
  selectedDate={selectedDate}
  markedDateKeys={runsByDate}
  onSelectDate={setSelectedDate}
  onShift={shiftFocusedDate}
/>
~~~

RecordHistoryScreen은 운동 기록·동기화 UI를 유지하며 공용 grid만 사용한다. HourglassHistoryScreen은 로컬 라운드만 조회하고 선택 날짜의 설정 시간·완료 수·물리 뒤집기 수·총 진행 시간을 표시한다. 상세 화면은 이벤트 타임라인과 삭제를 제공한다.

- [ ] **Step 4: 통과 확인**

Run: pnpm --filter daily-health test -- src/presentation/components/calendar/calendarMath.test.ts

Expected: PASS; 월/주 행렬과 시작일 날짜 키가 통과.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/presentation/components/calendar apps/daily-health/src/presentation/screens/RecordHistoryScreen.tsx apps/daily-health/src/presentation/screens/HourglassHistoryScreen.tsx apps/daily-health/src/presentation/screens/HourglassRunDetailScreen.tsx
git commit -m "feat(daily-health): add hourglass calendar history"
~~~

### Task 9: 통합 회귀 검증과 기기 점검

**Files:**
- Create: apps/daily-health/src/application/hourglass/hourglassFlow.test.ts
- Modify: apps/daily-health/README.md

**Consumes:** Task 2~8의 공개 서비스·컨텍스트·저장소 인터페이스.
**Produces:** 자동 핵심 흐름 검증과 Android/iOS 수동 기기 체크리스트.

- [ ] **Step 1: 실패 테스트 작성**

~~~ts
it('timer 선택 후 재실행해도 인증 복원을 기다리지 않는다', () => {
  expect(resolveInitialRoute({ startMode: 'timer', authStatus: 'initializing' })).toBe('hourglass');
});
~~~

- [ ] **Step 2: 실패 확인**

Run: pnpm --filter daily-health test -- src/application/hourglass/hourglassFlow.test.ts

Expected: FAIL until public contracts are connected.

- [ ] **Step 3: 통합 테스트와 수동 점검표 구현**

~~~md
- Android/iOS에서 세로 반전과 앞뒤 뒤집기를 각각 10회 반복해 라운드가 정확히 한 번씩 생성되는지 확인한다.
- 화면 꺼짐·백그라운드·강제 종료 후 절대 종료 시각으로 남은 시간 또는 완료 상태가 복원되는지 확인한다.
- 알림 권한 거부와 무음 모드에서도 버튼 기반 타이머가 계속 동작하는지 확인한다.
~~~

- [ ] **Step 4: 전체 검증**

Run: pnpm --filter daily-health test && pnpm --filter daily-health exec tsc --noEmit -p tsconfig.json

Expected: 모든 Vitest와 TypeScript 검사가 PASS.

- [ ] **Step 5: 커밋**

~~~bash
git add apps/daily-health/src/application/hourglass/hourglassFlow.test.ts apps/daily-health/README.md
git commit -m "test(daily-health): verify hourglass flows"
~~~

## Plan Self-Review

- Spec coverage: 시작 모드·인증·고정 게스트, 공개 타이머, 절대 종료 시각, 버튼·센서, 알림·소리, SQLite 라운드 이력, 공용 달력, 삭제와 기기 검증을 Task 1~9에 배정했다.
- Placeholder scan: 미결정 필드와 미정 정책을 남기지 않았고 자정 집계는 시작 시각 기준으로 고정했다.
- Type consistency: HourglassRun, HourglassEvent, TimerState, HourglassService, repository API를 Task 2~6에서 정의하고 이후 화면·달력 task가 소비한다.

