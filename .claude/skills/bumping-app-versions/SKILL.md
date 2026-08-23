---
name: bumping-app-versions
description: Use when preparing a release build for an Expo/React Native app in this monorepo (daily-health, action-dog, comment-filter, english-test, picture-diary) - decides whether a change is MAJOR, MINOR, or PATCH, and which files must be bumped together.
---

# Bumping App Versions

## Overview

Each app's version is `MAJOR.MINOR.PATCH` (e.g. `1.5.0`), same shape as semver but the meaning is adapted for a solo-dev mobile app with no external API consumers — there's no "breaking change to callers" concept, so the trigger is **user impact**, not API compatibility.

## The Rule

Classify the *whole release* by its single most significant change, not by counting commits.

| Bump | When | Example from this repo |
|---|---|---|
| **PATCH** (`1.4.2 → 1.4.3`) | Only bug fixes. No new screen, no new capability, nothing a user would describe as "new." Safe to ship anytime. | Fixing a layout clip, a crash, a wrong calculation. |
| **MINOR** (`1.4.3 → 1.5.0`) | At least one new user-facing feature or capability, even if bundled with fixes. Existing data and flows keep working exactly as before. **One new feature outweighs any number of bug fixes in the same release** — don't average them. | daily-health `1.4.3 → 1.5.0`: shipped alongside 3 bug fixes, but the hourglass timer is a new feature, so MINOR wins. |
| **MAJOR** (`1.x.x → 2.0.0`) | User-disruptive: forces a data migration that can fail, removes a feature people rely on, changes the monetization model, or is a deliberate relaunch/rebrand. Also: `0.x.y → 1.0.0` marks the first stable public release. | Not yet used in this repo — every app here is past 1.0.0. |
| **`0.y.z`** (pre-1.0) | The app hasn't had a stable public release yet. Bump MINOR freely for breaking changes too — nothing is stable to protect. Move to `1.0.0` once it's live on a store and you're committing to compatibility. | — |

Reset the lower parts on a bump: MINOR bump resets PATCH to 0 (`1.4.3 → 1.5.0`, not `1.4.4`). MAJOR resets both (`1.5.3 → 2.0.0`).

## What to Bump Together

Each app in this repo has **two independent sources of truth** that must move together by hand — `expo prebuild` is not relied on to resync them automatically here, since `android/` is committed and hand-patched (native modules, manifest edits):

1. **`apps/<app>/app.json`**
   - `expo.version` — the MAJOR.MINOR.PATCH string above
   - `expo.android.versionCode` — integer, **+1 every release, no exceptions**, independent of MAJOR/MINOR/PATCH
   - `expo.ios.buildNumber` — string integer, same rule: +1 every release
2. **`apps/<app>/android/app/build.gradle`**
   - `versionCode` — must exactly match `app.json`'s `android.versionCode`
   - `versionName` — must exactly match `app.json`'s `expo.version`

**Do not touch `package.json`'s `version` field.** In every app here it's stuck at a scaffold default (`0.1.0`, `0.0.0`) and isn't read by Expo or the store — it's a private npm package version, not the app version.

`versionCode`/`buildNumber` bump by exactly 1 regardless of whether the release is PATCH, MINOR, or MAJOR — Android Play Console and iOS both reject an upload whose build integer isn't strictly greater than the last one, and they don't care about the semantic size of the change.

## Worked Example

daily-health `1.4.3 → 1.5.0`, release containing 3 fixes + 2 features (plate diff display, hourglass timer):

- Classify: new features present → MINOR, not PATCH. Reset patch to 0.
- `app.json`: `"version": "1.4.3"` → `"1.5.0"`, `"versionCode": 16` → `17`, `"buildNumber": "2"` → `"3"`
- `android/app/build.gradle`: `versionCode 16` → `17`, `versionName "1.4.3"` → `"1.5.0"`

## Common Mistakes

- **Averaging fixes and features.** "3 fixes + 1 feature, mostly fixes, so PATCH" — wrong. One feature is enough for MINOR.
- **Bumping `versionCode` by the number of commits or files changed.** It's always +1 per *release*, not per change.
- **Editing only `app.json` or only `build.gradle`.** Android reads `build.gradle` for the actual native build; `app.json` drives the in-app update-check banner (`Constants.expoConfig.version`). Both must match or the app will think it needs to update itself.
- **Bumping `package.json`.** Not the app version in this repo — leave it alone.
