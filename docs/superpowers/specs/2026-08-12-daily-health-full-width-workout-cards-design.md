# 헬스독 운동 기록 카드 전체 폭 설계

## 목표

운동 기록 화면에서 왼손·오른손·일반 모드와 관계없이 운동 카드를 화면 너비에 가깝게 표시한다. 운동 카드의 좌우 바깥 여백은 각각 8dp로 통일하며, 날짜·세션 통계·분할 정보·메모 등 카드 외 영역은 현재 배치를 유지한다.

## 현재 원인

운동 기록 화면의 최상위 스크롤 컨테이너는 일반 모드에서 좌우 16dp 패딩을 사용한다. 한손 모드에서는 주 사용 손의 반대쪽 공간을 확보하기 위해 한쪽 48dp, 다른 쪽 20dp 패딩으로 바뀐다. 운동 카드가 이 컨테이너 안에서 그대로 늘어나므로 카드 너비도 함께 줄어들고, 특히 한손 모드에서 큰 빈 공간이 생긴다.

카드 내부의 `alignment`는 세트 원과 원판 안내를 왼쪽 또는 오른쪽에 배치하는 책임만 가진다. 따라서 카드 바깥 폭을 넓혀도 한손 조작 방향은 별도로 유지할 수 있다.

## 결정

운동 카드 각각을 감싸는 래퍼에 현재 스크롤 컨테이너의 좌우 패딩과 목표 카드 여백의 차이만큼 음수 마진을 적용한다.

```text
일반 모드: 부모 16 / 16 → 카드 마진 -8 / -8 → 화면 여백 8 / 8
왼손 모드: 부모 20 / 48 → 카드 마진 -12 / -40 → 화면 여백 8 / 8
오른손 모드: 부모 48 / 20 → 카드 마진 -40 / -12 → 화면 여백 8 / 8
```

화면 컴포넌트가 직접 숫자를 조합하지 않도록 순수 레이아웃 함수가 모드별 카드 마진을 반환한다. 운동 카드 래퍼만 이 값을 소비한다. `sectionLabelRow`, 날짜 선택기, 세션 요약, 강도 선택, 메모, 하단 버튼은 기존 컨테이너 패딩을 계속 사용한다.

## 구성 요소

### 운동 카드 여백 규칙

`workoutCardLayout.ts`에 다음 계약을 둔다.

```ts
type WorkoutCardLayoutInput = {
  oneHandEnabled: boolean;
  primaryHand: 'left' | 'right';
};

type WorkoutCardMargins = {
  marginLeft: number;
  marginRight: number;
};

function getWorkoutCardMargins(input: WorkoutCardLayoutInput): WorkoutCardMargins;
```

상수는 현재 화면 스타일과 동일하게 일반 좌우 패딩 16dp, 한손 모드 가까운 쪽 20dp, 먼 쪽 48dp, 목표 카드 여백 8dp를 사용한다.

### 운동 기록 화면

`WorkoutLogScreen`은 선택 프로그램의 한손 설정에서 `oneHandEnabled`와 `primaryHand`를 이미 계산하고 있다. 같은 값을 순수 함수에 전달해 카드 래퍼 스타일을 한 번 계산하고, `activeSession.exerciseLogs`의 각 카드 래퍼에 적용한다.

`ExerciseLogCard`의 내부 구현과 `alignment` prop은 변경하지 않는다. 따라서 현재 진행 중인 세트 원 실측 배치, 원판 증감 표시, 메뉴와 튜토리얼 ref 동작을 그대로 보존한다.

## 오류와 경계 조건

- 프로그램 한손 설정이 없거나 비활성화된 경우 일반 모드로 계산한다.
- 왼손과 오른손 모드는 방향만 다르고 최종 카드 바깥 여백은 모두 8dp다.
- 카드 래퍼에만 음수 마진을 적용해 수평 스크롤이나 다른 화면 요소의 넘침을 만들지 않는다.
- 화면 안전영역은 기존 `SafeAreaView`가 처리하므로 카드가 물리적 디스플레이 가장자리까지 침범하지 않는다.
- 태블릿에서도 카드 외 영역은 기존 폭을 유지하고 운동 카드만 가용 화면에 맞춰 넓어진다.

## 변경 파일

- Create: `apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.ts`
  - 모드별 카드 좌우 마진 계산
- Create: `apps/daily-health/src/presentation/screens/workout-log/workoutCardLayout.test.ts`
  - 일반·왼손·오른손 모드 결과 검증
- Modify: `apps/daily-health/src/presentation/screens/workout-log/WorkoutLogScreen.tsx`
  - 카드 마진 계산과 운동 카드 래퍼 적용

기존에 수정 중인 `ExerciseLogCard.tsx`, `styles.ts`, `setCircleLayout.ts`와 원판 관련 파일은 이 작업에서 변경하지 않는다.

## 검증

1. 순수 함수 테스트에서 일반 모드는 `-8/-8`, 왼손 모드는 `-12/-40`, 오른손 모드는 `-40/-12`를 반환하는지 확인한다.
2. daily-health 테스트와 TypeScript 검사를 실행한다.
3. Android 화면에서 일반·왼손·오른손 모드를 각각 확인한다.
4. 세 모드 모두 운동 카드 바깥 여백이 좌우 8dp인지 확인한다.
5. 날짜·통계·분할 정보·메모의 기존 좌우 여백이 바뀌지 않았는지 확인한다.
6. 세트 원, 원판 안내, 메뉴 버튼, 튜토리얼 포커스가 기존처럼 동작하는지 확인한다.

## 비범위

- 운동 카드 내부 패딩·폰트·세트 원 크기 변경
- 날짜·세션 통계·분할 정보·강도 선택·메모의 폭 변경
- 한손 모드 설정 자체의 제거 또는 의미 변경
- 태블릿 전용 최대 너비 정책 추가
