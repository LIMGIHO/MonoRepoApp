# 액션독 스코어 카드 공유 + 도전 링크 + API 36 대응 설계

- 날짜: 2026-07-26
- 대상 앱: `apps/action-dog` (package `com.giholim.actiondog`)
- 상태: 승인됨 (구현 대기)

## 0. 배경 — 스펙 전제와 실제의 차이

원 요청 스펙은 **네이티브 Kotlin/Compose/XML** 앱을 전제로 작성되었으나, 실제 앱은
**Expo React Native**다. 따라서 스펙의 네이티브 지시를 RN/Expo 관용 방식으로 번역해
**기존 클린 아키텍처를 그대로 따른다.**

실측 결과:

| 항목 | 실제 |
|---|---|
| 언어/UI | React Native 0.79.6 + TypeScript + Expo SDK 53 (React 19). 네이티브 android는 `expo prebuild` 산출물 |
| compileSdk / targetSdk | **이미 36** — `plugins/with-android-api36.js` + `android/gradle.properties` |
| minSdk | RN 0.79 기본 (24) |
| 게임 종료 / 점수 / 콤보 | `application/gameEngine.ts`, `presentation/hooks/useActionDogGame.ts`. `state.phase === 'game_over'`, `state.score`, `state.bestCombo`, 영구저장 `bestScore`(AsyncStorage). 게임오버 카드 UI: `ActionDogGameScreen.tsx` (약 730행) |
| 공유 기능 | 없음 |
| 딥링크 | `actiondog://` 스킴은 매니페스트에 등록됨, `Linking` 처리 코드는 없음 |
| Firebase | 없음 |
| 백엔드 | Supabase (랭킹) |
| 광고 SDK | `react-native-google-mobile-ads` (AdMob) — 네이티브 `.so` 포함 |
| 네비게이션 | React Navigation 없음. `App.tsx`가 `started` 불리언으로 Start↔Game 토글. 단일 Activity(`singleTask`, `screenOrientation=portrait`) |
| Edge-to-edge | 이미 활성 (`edgeToEdgeEnabled: true`, `react-native-edge-to-edge`, `react-native-safe-area-context`) |
| 뒤로가기 | RN `BackHandler` + `application/navigationGuard.ts` 사용 중. 네이티브 `onBackPressed()` 없음 |

## 1. 접근 원칙 (네이티브 스펙 → RN 번역)

| 스펙(네이티브) | RN 구현 |
|---|---|
| View→Bitmap 렌더 | `react-native-view-shot`의 `captureRef`로 오프스크린 1080×1080 View 캡처 |
| FileProvider XML 설정 | Expo가 자동 제공 (`expo-sharing`/`expo-file-system`이 `content://` 처리). 저장소 권한 추가 없음 |
| content:// + image/png + URI 읽기권한 | `expo-sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png' })`가 처리 |
| 캐시 디렉터리 저장 | `FileSystem.cacheDirectory` |
| onBackPressed → OnBackPressedDispatcher | 기존 `BackHandler` + `navigationGuard.ts` 유지 |
| ViewModel / SavedStateHandle | RN 상태 + AsyncStorage 백업 (Activity가 `configChanges`로 회전 시 재생성되지 않음) |

## 2. 스코어 카드 + 공유

### 2.1 렌더링 — `react-native-view-shot`
- 신규 컴포넌트 `presentation/components/ScoreCardCanvas.tsx`
  - 화면 밖(`position:absolute`, 화면 밖 좌표 또는 `collapsable={false}` off-screen)에 1080×1080 View 배치.
  - 포함 내용:
    - 앱 이름/로고 (기존 `assets` 아이콘·캐릭터 재사용)
    - **최종 점수 — 가장 크게**
    - 최고 콤보 (`state.bestCombo`)
    - 고정 문구 `내 기록을 넘을 수 있을까요?`
    - 하단 링크 텍스트 (도전 링크 또는 Play 스토어)
  - 한글은 시스템 폰트로 렌더 → 깨짐 없음.
- `captureRef(ref, { format: 'png', quality: 1, width: 1080, height: 1080, result: 'tmpfile' })`.

### 2.2 공유 파이프라인 — `infrastructure/share/scoreCardShare.ts`
1. `captureRef`로 PNG 생성 → `FileSystem.cacheDirectory` 하위 예: `actiondog-score-*.png`로 저장.
2. **오래된 공유 이미지 캐시 정리**: 캐시 디렉터리에서 `actiondog-score-` prefix 파일을 나열해 최근 1개(또는 N개) 제외 삭제.
3. `Sharing.isAvailableAsync()` 확인 후 `Sharing.shareAsync(uri, { mimeType: 'image/png' })`로 시스템 공유 시트 오픈.
- MIME: `image/png`. 권한 추가 없음. 실제 파일 경로는 외부 노출 안 됨(Expo FileProvider의 `content://`).

### 2.3 공유 문구
```
액션독에서 {점수}점을 기록했어요! 내 기록에 도전해보세요.
https://play.google.com/store/apps/details?id=com.giholim.actiondog
actiondog://challenge?score={점수}&v=1
```
- Play 스토어 링크: 미설치자 유입용.
- 커스텀 스킴 링크: 설치자 즉시 도전용.
- 카카오톡 등 공유 텍스트를 버리는 앱 대비, **점수·문구·링크를 카드 이미지에도 시각적으로 각인**한다.
- 참고: 이미지+텍스트 동시 전달은 수신 앱에 따라 텍스트가 무시될 수 있음(Android 플랫폼 특성). 이미지 각인으로 정보 손실을 방지.

### 2.4 UI 연결
- 게임오버 카드(`ActionDogGameScreen.tsx` 약 730행)에 `결과 공유` 버튼 추가.
- 버튼 → 오프스크린 카드 렌더 준비 → `captureRef` → 공유 시트.

### 2.5 신규 의존성
- `react-native-view-shot`, `expo-sharing`, `expo-file-system` (+ `expo prebuild` / 네이티브 재빌드).

## 3. 도전 링크 (딥링크)

### 3.1 파서 — `application/challengeLink.ts` (순수 함수, 향후 App Links 전환 대비 분리)
- `parseChallengeUrl(url: string): { score: number } | null`
- 검증:
  - 스킴 `actiondog`, host/path `challenge` 확인
  - `score`는 **숫자만** 허용 (정규식 `^\d+$`), `Number.isFinite`
  - **음수 차단**, `MAX_CHALLENGE_SCORE`(예: 100_000_000) 초과 차단
  - 검증 실패 시 `null` → 호출부는 일반 메인 화면 진행
- 전달 점수는 **랭킹/최고점수 데이터로 신뢰하지 않음**. 도전 화면 표시·결과 비교 전용.
- 단위 테스트 대상.

### 3.2 수신 — `App.tsx`
- `Linking.getInitialURL()`(콜드 스타트) + `Linking.addEventListener('url', ...)`(웜) 로 URL 수신 → `parseChallengeUrl` → `challengeScore` 상태 설정.
- 일반 실행(딥링크 없음) 시 도전 UI 미표시, 기존 화면과 동일 동작.

### 3.3 상태 유지
- `challengeScore`를 App 상태로 보유 + **AsyncStorage 백업**(백그라운드 복귀/프로세스 재생성 대비).
- 화면 회전은 Activity `configChanges`로 재생성되지 않으므로 문제 없음. AsyncStorage 백업으로 프로세스 종료 후 복귀까지 커버.
- 도전 완료(성공/실패 확인 또는 사용자가 도전 종료) 시 `challengeScore` 클리어.

### 3.4 UI
- 도전 모드 진입 시 StartScreen에 `{점수}점 기록에 도전합니다` 배너.
- 게임오버 시 도전 점수와 비교:
  - `state.score >= challengeScore` → `도전 성공`
  - 그 외 → `조금만 더!` (+ 격차 표시 여지)
  - `다시 도전` 버튼, `결과 공유` 버튼(내 점수로 새 카드)
- 일반 게임오버(도전 아님)에는 도전 문구 미표시.

## 4. Android 16 / API 36 대응

- **API 36**: 이미 `with-android-api36` 플러그인 + `gradle.properties`(compile/target 36, buildTools 36.0.0) 설정됨 → `expo prebuild`로 반영 확인만.
- **Edge-to-edge**: 이미 활성. 신규 `결과 공유`/도전 버튼·게임 터치 영역이 상태바/내비바와 겹치지 않도록 `safe-area-context` insets 점검·보정.
- **뒤로가기**: 지원 API `BackHandler` 유지. Predictive Back(targetSdk 36)용 `android:enableOnBackInvokedCallback` 매니페스트 확인. 게임 중 종료 확인·결과 화면 이동 흐름 회귀.
- **큰 화면**: 이미 `portrait` 고정. 태블릿 과확대 방지용 보드/카드 `maxWidth` 점검.
- **16KB 페이지 크기**: `react-native-google-mobile-ads`·React Native·Hermes `.so`의 16KB 정렬 여부 확인 후 보고. 비호환 SDK 발견 시 **이름과 대응 방법만 보고**, 임의 제거 금지.
- **파일 공유**: Expo FileProvider 사용(`content://`), `android:exported` 확인, 저장소 권한 추가 없음, 실제 파일 경로 외부 노출 없음.

## 5. 제외 범위 (구현하지 않음)
로그인/친구/채팅, 실시간 멀티플레이, 신규 백엔드, 랭킹 개편, 보상·수집·일일 미션, 대규모 아키텍처 변경.
(유입·흥미 부가 기능 후보 — 신기록 배지/동적 카피/승패 프레이밍/QR 각인 등 — 은 별도 회차로 보류.)

## 6. 테스트
- **단위(vitest)**: `challengeLink.ts` 파서(정상/음수/과대/오염/스킴불일치), 캐시 정리 로직.
- **에뮬레이터/수동**:
  1. 스코어 카드 이미지 생성
  2. 공유 Intent에 이미지+텍스트 포함
  3. 타 앱에서 이미지 열림
  4. 정상/비정상 도전 링크 파싱
  5. 음수·과대 점수 차단
  6. 도전 성공/실패 표시
  7. 일반 실행 시 도전 UI 미표시
  8. 프로세스/Activity 재생성 후 도전 점수 유지
  9. API 36 에뮬레이터 실행
  10. 시스템 바 영역 UI
  11. 뒤로가기 정상 동작
  12. 기존 게임·점수·랭킹 회귀

## 7. 예상 변경/신규 파일
- 신규:
  - `src/presentation/components/ScoreCardCanvas.tsx`
  - `src/infrastructure/share/scoreCardShare.ts`
  - `src/application/challengeLink.ts`
  - `tests/challengeLink.test.js`
- 수정:
  - `App.tsx` (딥링크 수신·도전 상태 유지)
  - `src/presentation/screens/ActionDogGameScreen.tsx` (결과 공유 버튼·도전 결과)
  - `src/presentation/screens/ActionDogStartScreen.tsx` (도전 배너)
  - `package.json` (의존성)
  - 필요 시 `app.config.ts`

## 8. 리스크 / 환경 메모
- 로컬 Java 24 — RN 0.79 Gradle 빌드는 JDK 17 선호. 빌드 시 JDK 조정 필요 가능.
- `ANDROID_HOME` 미설정(SDK는 `~/Library/Android/sdk` 존재). 빌드 전 환경변수 지정 필요.
- 현재 부팅된 `emulator-5554`가 offline. API 36 시스템 이미지/AVD 존재 여부는 빌드 시 확인.
- `react-native-view-shot` 등 신규 네이티브 의존성 → prebuild + 재빌드 필요.
