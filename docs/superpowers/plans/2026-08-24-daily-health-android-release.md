# 헬스독 Android 1.5.3 배포 번들 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 현재 헬스독 수정사항을 커밋하고 앱 버전을 `1.5.3`, Android 네이티브 빌드 번호를 `20`으로 올린 뒤 서명된 Android App Bundle을 만든다.

**Architecture:** 로컬 Expo 설정 `apps/daily-health/app.json`과 체크인된 Android 프로젝트의 `versionName`·`versionCode`를 동일하게 맞춘다. `app.json`은 client ID와 키를 포함해 저장소에서 무시되므로 커밋하지 않고, 기존 `MYAPP_UPLOAD_*` 설정과 루트 `keystores/my-release-key.jks`를 그대로 사용해 `:app:bundleRelease`로 번들을 생성하며 앱 테스트의 버전 계약도 함께 갱신한다.

**Tech Stack:** Expo 53, React Native 0.79, TypeScript, Vitest, Android Gradle Plugin, JKS upload keystore

## Global Constraints

- 앱 버전은 `1.5.3`으로 올린다.
- Android `versionCode`는 기존 `19`에서 `20`으로 올린다.
- 배포 메타데이터 `buildDate`는 현재 릴리스 날짜 `2026-08-24`로 기록한다.
- client ID와 키가 들어 있는 무시된 `apps/daily-health/app.json`은 로컬에서만 갱신한다.
- 릴리스 서명은 `keystores/my-release-key.jks`와 기존 Gradle properties를 사용한다.
- Google 로그인, 게스트 로그아웃, 캘린더 여백 수정사항을 누락하지 않고 하나의 커밋에 포함한다.
- 번들 산출물은 Git에 추가하지 않고 `apps/daily-health/releases/healthdog-1.5.3-vc20.aab`에 보관한다.

---

### Task 1: 릴리스 메타데이터와 테스트 갱신

**Files:**
- Modify: `apps/daily-health/app.json`
- Modify: `apps/daily-health/android/app/build.gradle:103-105`
- Modify: `apps/daily-health/App.test.ts:31-37`

**Interfaces:**
- `app.config.js` consumes `app.json` and exposes the version to `BuildSeal`.
- Gradle consumes `android/app/build.gradle` for the checked-in native release build.

- [ ] **Step 1: Update the source metadata**

Change the release values in `apps/daily-health/app.json`:

```json
"version": "1.5.3",
"android": {
  "versionCode": 20
},
"extra": {
  "buildDate": "2026-08-24"
}
```

- [ ] **Step 2: Keep the checked-in Android project in sync**

Change the release values in `apps/daily-health/android/app/build.gradle`:

```groovy
versionCode 20
versionName "1.5.3"
```

- [ ] **Step 3: Update the version contract test**

Update the existing `App.test.ts` assertion to expect:

```ts
expect(appConfig.expo.version).toBe('1.5.3');
expect(appConfig.expo.android.versionCode).toBe(20);
expect(appConfig.expo.extra).toMatchObject({ buildAuthor: 'Giho', buildDate: '2026-08-24' });
```

- [ ] **Step 4: Run the focused verification**

Run from `apps/daily-health`:

```bash
pnpm exec vitest run App.test.ts
pnpm exec tsc --noEmit
```

Expected: all focused tests pass and TypeScript exits with code 0.

### Task 2: Commit the complete Health Dog change set

**Files:**
- Add: `docs/superpowers/plans/2026-08-24-daily-health-android-release.md`
- Add: `apps/daily-health/src/presentation/screens/RecordHistoryScreen.test.ts`
- Add: `docs/superpowers/plans/2026-08-24-daily-health-calendar-premium-banner-spacing.md`
- Modify: all currently tracked Health Dog source, test, and calendar design files shown by `git status --short`

**Interfaces:**
- This commit contains the already verified guest logout/navigation/calendar fixes plus the release metadata.

- [ ] **Step 1: Verify the complete test suite before staging**

Run from `apps/daily-health`:

```bash
pnpm test
```

Expected: `70 passed` test files and `329 passed` tests, or a larger count if the release test set has expanded.

- [ ] **Step 2: Check the staged scope**

Run from the repository root:

```bash
git diff --check
git status --short
```

Stage only the current Health Dog source changes and documentation. Do not stage the ignored `apps/daily-health/app.json`:

```bash
git add apps/daily-health/App.test.ts \
  apps/daily-health/App.tsx \
  apps/daily-health/android/app/build.gradle \
  apps/daily-health/src/application/contexts/AuthContext.tsx \
  apps/daily-health/src/application/services/guestIdentityStore.test.ts \
  apps/daily-health/src/application/services/guestIdentityStore.ts \
  apps/daily-health/src/presentation/screens/RecordHistoryScreen.tsx \
  apps/daily-health/src/presentation/screens/RecordHistoryScreen.test.ts \
  docs/superpowers/specs/2026-08-24-daily-health-calendar-premium-banner-spacing-design.md \
  docs/superpowers/plans/2026-08-24-daily-health-calendar-premium-banner-spacing.md \
  docs/superpowers/plans/2026-08-24-daily-health-android-release.md
```

- [ ] **Step 3: Commit the staged changes**

```bash
git commit -m "release(daily-health): 1.5.3 Android bundle"
```

Expected: one new commit containing the fixes and version metadata.

### Task 3: Build and verify the signed Android App Bundle

**Files:**
- Create: `apps/daily-health/android/app/build/outputs/bundle/release/app-release.aab`
- Create: `apps/daily-health/releases/healthdog-1.5.3-vc20.aab`

**Interfaces:**
- Gradle reads the release keystore settings from `apps/daily-health/android/gradle.properties`.
- Expo's `export:embed` task embeds the production JavaScript bundle into the release artifact.

- [ ] **Step 1: Build the release bundle**

Run from `apps/daily-health/android`:

```bash
./gradlew :app:bundleRelease
```

Expected: `BUILD SUCCESSFUL` and `app/build/outputs/bundle/release/app-release.aab` exists.

- [ ] **Step 2: Copy the bundle to the release folder**

```bash
cp app/build/outputs/bundle/release/app-release.aab ../releases/healthdog-1.5.3-vc20.aab
```

- [ ] **Step 3: Verify artifact metadata and final repository state**

```bash
ls -lh ../releases/healthdog-1.5.3-vc20.aab
apkanalyzer manifest application-id ../releases/healthdog-1.5.3-vc20.aab
git status --short
git log -1 --oneline
```

Expected: the bundle is a non-empty signed `.aab`, application ID is `com.healthdog.app`, the release artifact remains ignored/untracked, and the latest commit is `release(daily-health): 1.5.3 Android bundle`.
