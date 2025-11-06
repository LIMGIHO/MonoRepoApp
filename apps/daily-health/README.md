# Daily Health App

Expo prebuild 베어 워크플로우 기반으로 작성된 Daily Health 앱입니다. `apps/comment-filter`와 동일한 Expo/RN 버전을 유지하도록 맞춰 두었습니다.

## Tech Stack
- Expo `~53.0.22` + React Native `0.79.6`
- TypeScript
- React Navigation (Native Stack)
- Expo Auth Session (Google OAuth 예정)
- Context 기반 상태 관리 (Auth, Program)

## Scripts
- `pnpm --filter daily-health start` : 개발 서버 실행
- `pnpm --filter daily-health android` : 안드로이드 빌드 실행
- `pnpm --filter daily-health ios` : iOS 빌드 실행
- `pnpm --filter daily-health prebuild` : 네이티브 프로젝트 생성 (`android/`, `ios/`)

## 최초 셋업
1. 루트에서 `pnpm install` 실행 (workspace 전체 의존성 설치).
2. 앱 디렉터리에서 `pnpm --filter daily-health prebuild` 실행하여 네이티브 프로젝트를 생성합니다.
3. `eas.json`, `app.json`의 `projectId`, `bundleIdentifier`, `package` 값을 실제 프로젝트 값으로 업데이트합니다.
4. `app.json`의 `extra.googleAuth` 또는 환경 변수에 Google OAuth 클라이언트 ID를 설정해야 로그인 화면이 동작합니다.

## 참고
- 메트로 설정은 워크스페이스 구조에 맞춰 node_modules 경로를 고정했습니다.
- 아이콘/스플래시는 임시 1px 이미지이므로 실제 디자인으로 교체해야 합니다.
- 기본 제공 운동 카탈로그와 사용자 정의 운동을 포함한 프로그램 편집 화면이 포함되어 있습니다.
- 프로그램 편집에서 참고 URL, 오프라인 노트, 분할 복제/재정렬, 휴식 타이머 및 피드백 설정(음성/햅틱·한손 모드·자동 증량)을 지원합니다.
