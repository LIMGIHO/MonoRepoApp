1. 모래시계
  1. 플레이스토어 검색어 다시 설정
  2. 빌드 배포
2. 액션독
  1. 플레이스토어에서 액션독, puzzle으로 검색하면 안나옴
  2. 주간리그 추가
  3. 일본어, 영어 로컬라이즈
  4. 빌드 배포



## 주요 발견 사항

1. [높음] 운동 관리에서 시작 선택 화면으로 돌아갈 수 없습니다.

  운동 관리 홈 헤더에는 프로필과 로그아웃만 있고, 시작 화면 버튼이 없습니다. 프로필 설정에도 진입점이 없습니다.

  현재는 로그아웃해야만 선택 화면으로 돌아갈 수 있apps/daily-health/src/presentation/screens/program-list/ProgramListScreen.tsx:119

- apps/daily-health/App.tsx:219

2. [높음] 알림 권한을 거부하면 완료 소리가 나지 않습니다.

  완료 시 expo-av로 인앱 소리를 재생하지 않고 다시 로컬 알림을 생성합니다. 알림 권한이 없으면 이 호출도 실패하므

  로 진동만 남습니다. “화면을 보고 있을 때는 소리·진동이 동작한다”는 안내와 실제 동작이 다릅니다.

- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:86
- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:156

3. [높음] 완료 알림이 중복되거나 일시정지 후에도 울릴 수 있습니다.

  알림 예약과 취소가 비동기인데 작업 세대값이나 취소 토큰이 없습니다. 예약 중 빠르게 일시정지하면 취소가 먼저 끝

  난 뒤 이전 예약이 뒤늦게 생성될 수 있습니다. 정상 완료 때도 기존 예약 알림과 즉시 알림이 둘 다 울릴 가능성이

  있습니다.

- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:86
- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:144

4. [높음] 기록 저장 실패 시 서비스 상태와 화면 상태가 달라집니다.

  서비스는 먼저 내부 상태를 running으로 바꾼 다음 SQLite에 저장합니다. 저장이 실패하면 화면은 새 상태를 적용하지

  못해 대기로 남지만 서비스 내부에서는 이미 진행 중입니다. 안내 문구와 달리 재시도 큐도 없습니다.

- apps/daily-health/src/application/services/hourglassTimerService.ts:50
- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:103

5. [중간] 종료 순간 일시정지를 누르면 완료 기록이 누락될 수 있습니다.

  종료 시각 직후, 250ms 틱이 처리되기 전에 일시정지를 누르면 상태 머신은 completed를 반환합니다. 하지만 서비스의

  pause()는 paused일 때만 기록을 갱신하므로 완료 이벤트와 종료 시각이 저장되지 않습니다.

- apps/daily-health/src/domain/hourglass/timerMachine.ts:68
- apps/daily-health/src/application/services/hourglassTimerService.ts:98

6. [중간] 달력이나 시작 선택 화면에서도 뒤집기 센서가 계속 동작합니다.

  네이티브 스택은 이전 화면을 보통 마운트 상태로 유지합니다. 현재 센서는 화면 포커스를 확인하지 않아 기록을 보거

  나 모드를 선택하는 중에도 휴대폰을 뒤집으면 타이머가 재시작될 수 있습니다.

- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:170
- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:225

7. [중간] 로그인된 계정이 있어도 선택 화면에서는 Google 로그인을 다시 요구합니다.

- apps/daily-health/src/presentation/screens/LoginScreen.tsx:173

  고정 높이 모래시계, 64px 타이머, 시간 선택기, 버튼과 설정을 스크롤 없는 중앙 정렬 화면에 모두 배치했습니다.

  iPhone SE급 화면이나 큰 글자 설정에서 조작부가 화면 밖으로 나갈 가능성이 큽니다.
- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:228
- apps/daily-health/src/presentation/screens/HourglassScreen.tsx:270

  진행 중인 라운드도 완료 여부만 확인해 중단으로 표시합니다. endedAt === null이면 진행 중으로 구분해야 합니다.
- apps/daily-health/src/presentation/screens/HourglassHistoryScreen.tsx:126

## 설계상 미완료된 부분

- 전체 모래시계 기록 초기화 UI가 없습니다.
- 운동 기록과 모래시계가 사용하는 공용 달력 컴포넌트가 추출되지 않았습니다.
- 소리·진동·화면 켜짐 설정이 없습니다.

  반면 기기 로컬 기록에 계정 ID를 넣지 않은 점, 시작 모드 저장, 고정 게스트 ID, 월간·주간 기록 및 상세 삭제, 절

  대 종료 시각 기반 타이머는 의도대로 구현되어 있습니다.

## 자동 검사 결과

- TypeScript 검사: 통과
- Android Metro 번들: 성공
- git diff --check: 통과
- 린트: 프로젝트에 실행 가능한 lint 스크립트/설정이 없어 미실행
- 실제 기기 센서·알림·화면 꺼짐 검증은 별도로 필요

  우선순위는 시작 화면 복귀 → 완료 소리/알림 경합 → 저장 실패 처리 → 센서 포커스 제한 → 반응형 화면 순서가 좋습

  니다. 이번 점검에서는 코드를 변경하지 않았습니다.

