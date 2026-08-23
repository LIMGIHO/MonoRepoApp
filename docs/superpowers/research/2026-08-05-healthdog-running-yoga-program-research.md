# 헬스독 러닝·요가 및 운동 프로그램 리서치

작성일: 2026-08-05  
대상: `apps/daily-health`(헬스독)  
성격: 제품·도메인 조사 자료. 구현 승인 전에는 이 문서의 제안을 코드에 반영하지 않는다.

## 결론

헬스독에는 이미 세트·반복·중량·시간 운동과 운동 세션 저장 흐름이 있다. 따라서 러닝과 요가를 단순히 `running`이라는 시간 기반 운동 하나로 확장하면 초급 루틴은 만들 수 있지만, 프로그램의 핵심인 **다음 세션 계산·진행도·완료 기록**을 정확하게 표현할 수 없다.

- 러닝은 `거리/시간`, `페이스 또는 RPE`, `인터벌 블록`, `랩`, `경로`를 다뤄야 하므로 전용 `running` 프로토콜과 세션 요약이 필요하다.
- 요가는 중량·반복 대신 `순서가 있는 동작`, `홀드 시간`, `호흡`, `난이도별 변형`, `금기/주의`가 핵심이므로 전용 `yoga` 프로토콜과 플로우(step) 모델이 적합하다.
- 1차 출시는 GPS·자세 인식 없이 오프라인 타이머, 음성 큐, 수동 완료, RPE 기록을 제공하는 것이 안전하고 현재 구조와 가장 잘 맞는다.
- GPS 경로와 Health Connect 동기화, 카메라 자세 인식은 각각 별도 단계로 분리한다. 원시 위치 경로와 건강 데이터는 민감 정보이므로 기본값으로 서버 동기화하지 않는다.

## 현재 코드베이스에서 확인한 기반과 한계

| 구분 | 현재 기반 | 부족한 점 | 설계 판단 |
| --- | --- | --- | --- |
| 프로그램 | `ProgramDay`와 `ProgramExercise`, `ProgramProtocol`이 존재하며 5/3/1을 프로토콜로 분리함 | `ProgramProtocol`이 현재 5/3/1 단일 유니온 | 러닝·요가도 5/3/1과 같은 프로토콜 경계로 추가 |
| 시간 운동 | `metricType: 'time'`, 세트 타이머, 자동 시간 증가가 있음 | 거리, 페이스, 인터벌의 work/recovery 의미가 없음 | 단순 시간 운동은 유지하되 러닝 세션을 대체하지 않음 |
| 기록 | 세션 상태, 세트 상태, 자각 강도, 심박·칼로리 필드가 있음 | 거리·평균 페이스·랩·GPS 경로·요가 플로우 완료 상태가 없음 | 운동별 요약을 분리해 하위 호환성을 보장 |
| 음성/앱 상태 | `expo-speech`, 휴식 알림·타이머와 Android 네이티브 모듈 운용 경험이 있음 | 야외 운동 중 지속 위치 수집과 앱 종료 복원은 없음 | 러닝 1차는 포그라운드 타이머, GPS는 전용 네이티브 어댑터 단계 |
| 콘텐츠 | 러닝 프리셋·이미지와 안전 문구가 있음 | 요가 자세 카탈로그·변형·저작권 관리 정책이 없음 | 자체 제작/정식 라이선스 자산만 사용하고 외부 영상·설명은 복제하지 않음 |

확인 파일: `src/domain/entities/program.ts`, `src/domain/entities/workoutLog.ts`, `src/application/contexts/WorkoutLogContext.tsx`, `src/application/contexts/ProgramContext.tsx`, `src/domain/constants/exerciseCatalog.ts`, `src/domain/programCoach/programDraftBuilder.ts`.

## 유명 프로그램에서 추출할 수 있는 제품 패턴

아래는 특정 프로그램의 전문·영상·브랜드 콘텐츠를 복제하기 위한 목록이 아니다. 헬스독에서 재사용 가능한 **운동 처방 모델과 상태 전이**를 추출한 자료다. 브랜드명, 원문 계획표, 영상, 일러스트를 상용으로 제공할 때는 별도의 사용 권한 검토가 필요하다.

| 수준/목적 | 대표 프로그램·모델 | 핵심 진행 규칙 | 앱에 필요한 엔진 |
| --- | --- | --- | --- |
| 초급 근력 | StrongLifts 5×5 | A/B를 번갈아 주 3회 수행, 성공하면 다음 동일 운동 중량 증가 | 교대 일자, 운동별 성공 판정, 선형 증량/디로드 |
| 초급 근력 | Starting Strength Novice Linear Progression | A/B 전신 훈련, 회복 가능한 매 세션 증량, 진행에 따라 구성 변경 | 단계(phase), 조건부 운동 교체, 작은 증량 단위 |
| 중급 근력 | 5/3/1 | 훈련최대치(TM) 기준 퍼센트, 4주와 사이클, 보조운동 분리 | 이미 구현 중인 스냅샷·사이클·TM 엔진 |
| 중급 근력 | Texas Method/주간 파동 모델 | 한 주 안에서 볼륨·회복·강도일의 역할을 나눔 | 요일 역할, 주 단위 완료율, 피로 경고 |
| 고급 근력 | 블록 주기화 및 RPE 기반 자기조절 | 누적→강도화→회복/피킹 블록, 당일 컨디션에 따른 부하 조절 | 블록 캘린더, RPE/RIR, 계획 대비 실제 결과와 자동 조정 제안 |
| 초급 러닝 | Couch to 5K | 9주·주 3회, 걷기와 달리기를 교대하고 휴식일을 둠 | 시간 인터벌, 주차 잠금/건너뛰기, 음성 큐, 완료 연속성 |
| 중급 러닝 | VDOT/훈련 페이스 모델 | 현재 수행 능력에서 Easy·Threshold·Interval 등 훈련 강도를 산출 | 평가 결과, 페이스 범위, 거리/시간 기반 인터벌, 목표 이탈 표시 |
| 고급 러닝 | 베이스→빌드→테이퍼/레이스 블록 | 목표 대회에 맞춰 훈련량·강도·회복을 블록 단위로 변경 | 목표일, 주간 부하, 회복 주, 계획 버전 스냅샷 |
| 초급~중급 요가 | 30일 습관 챌린지 | 매일 짧은 연습을 순차 수행하고 난이도 변형을 안내 | day 순서, 건너뛰기/재시작, 시간별 플로우, 변형 선택 |
| 중급~고급 요가 | 아쉬탕가 Primary Series와 같은 고정 시퀀스 | 워밍업→자세 순서→마무리의 일관된 흐름 | 순서 보존, 단계별 완료·보류, 자세별 홀드/호흡·변형 |

### 수준은 경력이나 1RM만으로 정하지 않는다

Starting Strength는 초급자를 한 번의 훈련 자극 뒤 약 48~72시간에 회복·적응해 다음 세션에 진전할 수 있는 사람으로 설명한다. 따라서 헬스독의 `beginner/intermediate/advanced`는 자기 보고식 경력 외에 최근 완료율, 실패, 휴식일, 세션 RPE를 함께 반영해야 한다. 프로그램 추천은 강제가 아니라 추천·변경 가능 상태여야 한다.

### 공통 엔진으로 표준화할 네 가지

1. **계획 스냅샷**: 세션 시작 시점의 주차·목표·강도 범위를 `protocolSession`에 복사한다. 나중에 프로그램을 수정해도 과거 기록은 변하지 않는다.
2. **완료 판정**: 중량은 세트 성공, 러닝은 블록 완료/수동 완료, 요가는 필수 step 완료로 각자 정의한다. 공통 `completed`만 재사용하고 규칙은 프로토콜이 소유한다.
3. **다음 세션 결정**: 달력 날짜가 아니라 마지막으로 유효 완료한 프로토콜 세션을 기준으로 계산한다. 부상·여행 등으로 건너뛴 사용자는 ‘그대로 반복’과 ‘다음 주차로 이동’을 명시적으로 고른다.
4. **자기조절 입력**: 운동 후 RPE와 통증/불편 여부를 별도 입력한다. 단, 앱이 진단하거나 의학적 처방을 내리지 않는다.

## 러닝: 출시 단계와 구현 방안

### 권장 제품 범위

| 단계 | 사용자 가치 | 범위 | 제외 범위 |
| --- | --- | --- | --- |
| R1: 타이머 기반 9주 입문 | 초보자가 걷기/달리기 구간을 놓치지 않고 5K 습관을 만듦 | 9주·주 3회, 워밍업/달리기/걷기/쿨다운, 음성·진동 큐, RPE, 수동 완료 | GPS, 지도, 자동 거리, 심박 기반 처방 |
| R2: 거리·페이스 기록 | 일반 러너가 실제 수행과 목표를 비교 | 수동 거리, 평균/구간 페이스, 트레드밀 모드, 랩, 주간 거리 | 백그라운드 GPS, Health Connect 쓰기 |
| R3: 야외 트래킹 | 야외 달리기의 경로와 실시간 현황 | 권한 동의, 포그라운드 위치 서비스, GPS 샘플 필터, 경로 미리보기, 자동 랩 | 카메라 기반 보폭·폼 코칭 |
| R4: 고급 계획·연동 | 목표 기록/대회 중심 훈련 | 5K·10K·하프 목표, VDOT/페이스 영역, 베이스·빌드·테이퍼, 선택적 Health Connect | 자동 의료 판단, 외부 코치 플랜 무단 복제 |

### R1의 9주 입문 프로그램은 독자 정의로 구현한다

NHS Couch to 5K는 9주간 주 3회, 걷기와 달리기 교대, 운동 사이 휴식일, 최종 30분 연속 달리기라는 구조를 제공한다. 헬스독은 이 구조를 참고하되 세션 문구·오디오·세부 블록을 자체 작성하고 `헬스독 9주 걷기·달리기 입문`으로 제공한다.

각 세션은 다음 블록으로 구성한다.

```ts
type RunBlockKind = 'warmup' | 'run' | 'walk' | 'cooldown';

type RunningBlock = {
  id: string;
  kind: RunBlockKind;
  target: { type: 'time'; seconds: number } | { type: 'distance'; meters: number };
  intensity: { method: 'rpe'; min: number; max: number };
  cue?: string;
  repeat?: number;
};
```

예시는 `5분 걷기 → (1분 가벼운 달리기 + 90초 걷기) × 8 → 5분 걷기`다. 이는 초급 세션의 데이터 표현 예시일 뿐, NHS 계획표를 그대로 전재한 것이 아니다. 실제 시작 전 건강 우려가 있는 사용자는 의료 전문가와 상의하라는 안내와 통증 시 중단 안내를 노출한다.

### 러닝 도메인 모델

`ExerciseMetricType`에 `distance`나 `pace`를 억지로 추가하지 않는다. 기존 세트 모델의 `targetReps`/`actualWeightKg`는 거리와 페이스를 안전하게 표현하지 못한다. 대신 프로토콜 전용 타입을 둔다.

```ts
type RunningProtocol = {
  kind: 'running';
  version: 1;
  planId: 'run-walk-5k-9w' | 'base-8w' | 'race-5k-8w';
  currentWorkoutIndex: number;
  schedule: { sessionsPerWeek: number; restDaysRequired: boolean };
  intensityMethod: 'rpe' | 'pace';
};

type RunningSessionSnapshot = {
  kind: 'running';
  planId: RunningProtocol['planId'];
  workoutIndex: number;
  week: number;
  blocks: RunningBlock[];
};

type RunSessionSummary = {
  source: 'manual' | 'treadmill' | 'gps' | 'health-connect';
  distanceMeters?: number;
  activeDurationSeconds: number;
  elapsedDurationSeconds: number;
  averagePaceSecondsPerKm?: number;
  laps?: Array<{ distanceMeters: number; durationSeconds: number }>;
  route?: { storage: 'local-only' | 'synced'; points: Array<RunRoutePoint> };
};
```

`ProgramProtocol`과 `WorkoutSessionLog.protocolSession`은 각각 `RunningProtocol`, `RunningSessionSnapshot`을 유니온에 추가한다. `RunSessionSummary`는 세트 로그와 중복시키지 않고 `WorkoutSessionLog.activitySummary` 같은 선택 필드로 둔다. 기존 웨이트/5/3/1 저장 데이터의 기본값은 `undefined`여야 한다.

### 러닝 세션 상태와 화면

```text
계획 선택 → 세션 시작(스냅샷 저장) → 현재 블록 카운트다운
        ↘ 일시 정지/재개                    ↘ 블록 완료 → 다음 블록
세션 종료 → RPE/불편 여부/수동 거리 입력 → 로컬 저장 완료 → 다음 세션 제안
```

- 화면은 `현재 블록`, `남은 시간`, `이번 반복/전체 반복`, `RPE 목표`, `일시 정지/종료`만 먼저 보여 준다.
- `expo-speech`로 ‘20초 후 달리기’, ‘걷기로 전환’ 같은 짧은 큐를 내보내고, 기존 피드백 설정의 햅틱을 재사용한다.
- 앱이 백그라운드에 들어가도 R1 타이머는 기준 시각에서 남은 시간을 재계산한다. JavaScript interval만 믿지 않는다.
- 세션 종료는 현재 5/3/1 안정화 계획과 같은 원칙으로 로컬 저장이 성공한 뒤에만 완료 UI와 다음 세션을 표시한다.

### GPS와 Health Connect는 R3 이후로 제한한다

Android Health Connect는 운동 세션, 거리·속도·심박·고도, GPS 경로를 지원한다. 다만 경로는 별도 권한이 필요하고, 다른 앱이 만든 경로의 백그라운드 읽기는 사용자 상호작용 시 동의를 요청할 수 있다. Google은 위치를 묶어서 저장하고 정확도가 낮은 GPS 포인트를 걸러 배터리·데이터 품질을 관리하도록 안내한다.

따라서 다음 원칙을 적용한다.

- 야외 GPS는 **명시적 시작 버튼** 뒤에만 수집하고, Android에서는 포그라운드 서비스와 위치 권한을 제공한다.
- GPS 원시 좌표는 기본 로컬 저장, Supabase 동기화는 사용자가 `경로 동기화`를 별도 선택한 경우만 허용한다.
- GPS 미동의·권한 거부·실내 트레드밀에서는 수동 거리/시간으로 정상 완료할 수 있어야 한다.
- Health Connect는 독립 인프라 어댑터로 격리한다. `infrastructure/healthConnect`가 플랫폼 권한과 읽기/쓰기를 책임지고, 도메인은 `RunSessionSummary`만 안다.
- iOS HealthKit 지원 여부와 사용자 가치가 검증되기 전에는 Android와 동일한 자동 동기화를 약속하지 않는다.

## 요가: 출시 단계와 구현 방안

### 제품 방향

요가의 핵심은 ‘몇 kg을 들었는가’가 아니라 안전하게 흐름을 따라 했는지, 각자에게 맞는 변형을 선택했는지, 꾸준히 실천했는지다. 초기 제품은 영상 스트리밍이나 카메라 자세 교정이 아니라 **텍스트·자체 제작 일러스트·오디오 큐 기반의 짧은 가이드 플로우**가 가장 현실적이다.

| 단계 | 사용자 가치 | 구현 범위 |
| --- | --- | --- |
| Y1: 10~20분 기본 플로우 | 언제든 따라 할 수 있는 짧은 회복·유연성 루틴 | 3개 목표(아침 가동성/운동 후 회복/휴식), 자세 카드, 좌우 안내, 홀드 타이머, 완료·RPE |
| Y2: 14일·30일 순차 프로그램 | 습관과 점진적 난이도 | Day 순서, 휴식일, 변형 선택, 재시작/건너뛰기, 주간 완료율 |
| Y3: 사용자 맞춤 플로우 | 시간·목표·제한에 맞는 구성 | 목적/시간/경험/피해야 할 동작 기반의 규칙형 조합, 사전 검토된 동작만 사용 |
| Y4: 기기·카메라 보조 | 선택적 자세 피드백 | 온디바이스 처리 우선, 촬영 동의·보관 안 함, ‘참고용’ 피드백만 제공 |

### 요가 플로우 모델

`ProgramDay.exercises`만으로도 ‘플랭크 30초’ 정도는 기록할 수 있다. 그러나 호흡, 좌/우, 준비물, 변형, 단계 간 전환을 잃어버리므로 실제 요가 프로그램은 다음처럼 모델링한다.

```ts
type YogaFlowStep = {
  id: string;
  poseId: string;
  phase: 'arrival' | 'warmup' | 'flow' | 'hold' | 'cooldown' | 'breath';
  durationSeconds: number;
  side?: 'left' | 'right' | 'both';
  breaths?: number;
  cue: string;
  modificationPoseId?: string;
  contraindicationTags: string[];
};

type YogaProtocol = {
  kind: 'yoga';
  version: 1;
  seriesId: 'mobility-14d' | 'recovery-14d' | 'foundation-30d';
  currentPracticeIndex: number;
  level: 'beginner' | 'intermediate';
};

type YogaSessionSnapshot = {
  kind: 'yoga';
  seriesId: YogaProtocol['seriesId'];
  practiceIndex: number;
  steps: YogaFlowStep[];
};
```

동작 카탈로그는 `domain/constants/yogaPoseCatalog.ts`에 `이름`, `설명`, `자체 제작 이미지 키`, `대체 자세`, `주의 태그`, `필수 준비물`만 둔다. 의학적 진단명에 따른 개인 처방을 자동화하지 말고, 임신·급성 통증·수술 회복 등은 시작 전 전문가 상담 안내와 전체 프로그램 제외 옵션으로 처리한다.

### 첫 콘텐츠 묶음

외부 강좌를 베끼지 않는 자체 플로우로 아래 세 묶음을 우선 제공한다.

| 플로우 | 길이 | 목표 | 난이도·콘텐츠 원칙 |
| --- | --- | --- | --- |
| 아침 가동성 | 10분 | 목·어깨·등·골반을 부드럽게 깨움 | 바닥/의자 변형을 함께 제시, 강한 후굴·역자세 제외 |
| 운동 후 회복 | 15분 | 호흡을 가라앉히고 큰 관절을 편안하게 움직임 | 기록은 스트레칭 효과의 의학적 보장이 아니라 주관적 회복감 |
| 기초 플로우 | 20분 | 기본 전환과 균형을 익힘 | 처음부터 난이도를 올리지 않고, 사용자가 변형을 선택하면 성공으로 인정 |

Yoga With Adriene의 30일 시리즈처럼 순차 연습·일일 동기 부여·모든 수준을 위한 변형 안내는 제품 구조에 참고할 수 있다. 단, 그 영상, 스크립트, 명칭, 일별 구성을 앱 콘텐츠로 전재하지 않는다. 아쉬탕가 Primary Series처럼 고정 순서가 중요한 스타일은 초급 MVP의 기본값으로 삼지 말고, 향후 별도 스타일 팩과 자격 있는 콘텐츠 감수를 거쳐 검토한다.

### 요가 세션 UX

- 한 화면에 현재 자세, 남은 시간 또는 호흡 수, 좌/우, 한 줄 큐, `변형 보기`, `다음`만 노출한다.
- `변형 보기`를 선택해도 실패가 아니다. 완료 기록에는 선택한 변형만 남긴다.
- 타이머 종료가 곧바로 다음 자세로 넘어가면 초보자가 불안해질 수 있으므로 `다음` 확인을 기본값으로 둔다. 자동 전환은 접근성 설정으로만 선택한다.
- 자세 인식은 구현해도 안전·정확도 문제 때문에 ‘목적에 맞는 자세인지 참고하라’는 수준을 넘지 않는다. 의료·부상 예방·교정 효과를 주장하지 않는다.

## 권장 아키텍처와 경계

```text
domain/
  programProtocols/
    running.ts              계획·다음 세션·완료 판정(순수 함수)
    yoga.ts                 플로우·다음 연습·완료 판정(순수 함수)
  entities/
    program.ts              ProgramProtocol 유니온 확장
    workoutLog.ts           활동별 요약·스냅샷 유니온 확장
  constants/
    runningPlans.ts         자체 작성 입문 계획 데이터
    yogaPoseCatalog.ts      자체 제작 자세 메타데이터
    yogaFlows.ts            자체 작성 플로우 데이터

application/
  services/
    activitySessionService.ts  시작/일시정지/종료/저장 순서
  contexts/
    WorkoutLogContext.tsx      공통 세션 영속화만 담당

infrastructure/
  location/                   GPS 수집·필터·권한 어댑터(R3)
  healthConnect/              Android Health Connect 어댑터(R4)

presentation/
  screens/running/            계획, 라이브 세션, 결과
  screens/yoga/               시리즈, 플로우 플레이어, 결과
  components/activity/        공통 타이머·음성 큐·RPE 입력
```

핵심은 `WorkoutLogContext`에 러닝·요가 계산 로직을 넣지 않는 것이다. 컨텍스트는 세션을 원자적으로 저장·동기화하고, 각 프로토콜은 어떤 세션이 다음인지와 성공 여부를 결정한다. GPS·Health Connect 권한/플랫폼 코드는 인프라 계층을 넘지 않아야 테스트 가능한 도메인 규칙을 유지할 수 있다.

## 검증 계획

### 도메인 테스트

- 9주 입문 러닝의 27개 세션이 올바른 순서로 생성되고, 저장된 스냅샷은 계획 변경 뒤에도 변하지 않는다.
- 러닝 세션을 중단·건너뛰기·재시작했을 때 다음 세션 정책(반복/이동)이 명시적으로 적용된다.
- GPS가 없거나 거리가 0이어도 R1 시간 기반 세션은 완료할 수 있다.
- 요가 step의 좌/우, 변형 자세, 필수 step/선택 step이 완료 판정에 맞게 처리된다.
- 기존 `weight`, `reps`, `time`, 5/3/1 저장 데이터 정규화 회귀가 통과한다.

### 애플리케이션 테스트

- 세션 완료 UI와 다음 운동 제안은 로컬 저장 완료 뒤에만 노출한다.
- 백그라운드 복귀 뒤 러닝 타이머가 기준 시각으로 재계산된다.
- 음성/햅틱 비활성, 권한 거부, 화면 잠금, 앱 재시작 모두 수동 완료 경로를 막지 않는다.
- GPS 필터는 정확도 부족 지점, 시간 역행 지점, 비정상 속도 지점을 거부한다.

### 수동 기기 점검

- Android 실기기에서 러닝 세션 중 화면 잠금, 전화/알림, 권한 거부, 트레드밀 수동 기록을 확인한다.
- Health Connect가 없거나 비활성인 기기에서도 앱의 기본 러닝 기능이 정상 동작하는지 확인한다.
- 요가 플로우를 작은 화면·큰 글자·스크린 리더·한 손 모드에서 검토한다.
- 운동 전문가가 모든 자체 작성 자세 큐·변형·주의 문구를 출시 전 감수한다.

## 우선순위 제안

1. 현재 5/3/1 안정화 계획을 먼저 완료한다. 세션 완료의 저장 순서와 스냅샷 불변성은 러닝·요가에도 그대로 필요한 기반이다.
2. 러닝 R1(9주 시간 인터벌)과 요가 Y1(짧은 3개 플로우)을 별도 설계·구현 단위로 나눈다. 두 기능을 동시에 도입하지 않는다.
3. 러닝 R2의 수동 거리/페이스와 요가 Y2의 순차 시리즈를 추가한다.
4. 실제 사용 수요·권한 동의율·배터리 영향을 확인한 뒤에만 러닝 R3 GPS와 R4 Health Connect를 진행한다.
5. 카메라 자세 인식, 외부 동영상 라이브러리, 고급 대회 플랜은 콘텐츠 권리·개인정보·전문가 감수 체계를 마련한 뒤 별도 프로젝트로 다룬다.

## 참고 자료

- [StrongLifts 5×5 Workout Program](https://stronglifts.com/stronglifts-5x5/workout-program/) — 주 3회, 휴식일, 성공 시 증량이라는 초급 선형 진행 모델.
- [Starting Strength Novice Program](https://startingstrength.com/get-started/programs) — A/B 구성, 세션 단위 증량과 진행 단계의 예.
- [Starting Strength의 novice 정의](https://startingstrength.com/glossary/training-advancement/novice) — 수준을 절대 중량이 아닌 회복·적응 속도로 보는 근거.
- [NHS Couch to 5K](https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan/) — 9주, 주 3회, 걷기/달리기, 휴식일을 갖는 입문 러닝 구조.
- [VDOT 맞춤 러닝 플랜](https://vdoto2.com/custom-training-plans) — Easy·Threshold·Interval·Repetition처럼 강도 영역을 다루는 모델.
- [TrainingPeaks의 베이스·빌드·테이퍼 설명](https://www.trainingpeaks.com/blog/base-training-for-beginners/) — 고급 지구력 계획의 블록 구분 참고.
- [Yoga With Adriene 30 Days FAQ](https://yogawithadriene.com/frequently-asked-questions/) — 순차 연습과 난이도 변형을 제공하는 습관 프로그램의 UX 참고(콘텐츠 복제 금지).
- [WHO 신체활동 권고](https://www.who.int/initiatives/behealthy/physical-activity) — 성인의 주간 유산소·근력 활동 기준을 소개하는 공중보건 자료.
- [Android Health Connect 운동 경험 가이드](https://developer.android.com/health-and-fitness/health-connect/experiences/workouts) — 운동 세션, 경로, 심박·속도·거리, 배치 저장과 권한의 공식 구현 지침.
- [Android Health Connect 경로 가이드](https://developer.android.com/health-and-fitness/health-connect/features/exercise-routes) — 경로 권한과 백그라운드 읽기 제약.

