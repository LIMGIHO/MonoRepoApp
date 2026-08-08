import { describe, expect, it } from 'vitest';

import type { FiveThreeOneProtocol, WorkoutProgram } from '../entities/program';
import type { WorkoutSessionLog } from '../entities/workoutLog';
import {
  applyFiveThreeOnePlanToDay,
  applyFiveThreeOneAssistancePrescriptions,
  buildFiveThreeOneSessionPlan,
  estimateFiveThreeOneTrainingMaxes,
  getFiveThreeOneMainLiftFailure,
  getFiveThreeOneProgress,
  getFiveThreeOneSessionStatusLabel,
  isFiveThreeOneProgram,
  isFiveThreeOneMainLift,
  isFiveThreeOneProtocolManagedExercise,
  getFiveThreeOneAssistanceProgressionMode,
  setFiveThreeOneAssistanceProgressionMode,
  reduceFiveThreeOneTrainingMax,
  requiresFiveThreeOneTrainingMax,
} from './fiveThreeOne';

const program = {
  id: '531',
  name: '5/3/1 근력 4일',
  splitCount: 4,
  days: [
    { id: 'press', title: '오버헤드 프레스', order: 0, exercises: [{ id: 'press-main', presetId: 'overhead-press', name: '오버헤드 프레스', sets: 3, reps: 5, setTargets: [5, 5, 5], setWeights: [0, 0, 0], weightKg: 0, restSeconds: 180, referenceResources: [] }] },
    { id: 'deadlift', title: '데드리프트', order: 1, exercises: [{ id: 'deadlift-main', presetId: 'deadlift', name: '데드리프트', sets: 3, reps: 5, setTargets: [5, 5, 5], setWeights: [0, 0, 0], weightKg: 0, restSeconds: 180, referenceResources: [] }] },
    { id: 'bench', title: '벤치 프레스', order: 2, exercises: [{ id: 'bench-main', presetId: 'bench-press', name: '벤치 프레스', sets: 3, reps: 5, setTargets: [5, 5, 5], setWeights: [0, 0, 0], weightKg: 0, restSeconds: 180, referenceResources: [] }] },
    { id: 'squat', title: '스쿼트', order: 3, exercises: [{ id: 'squat-main', presetId: 'squat', name: '바벨 스쿼트', sets: 3, reps: 5, setTargets: [5, 5, 5], setWeights: [0, 0, 0], weightKg: 0, restSeconds: 180, referenceResources: [] }] },
  ],
  settings: { equipment: { minPlateWeight: 0.5 } },
  createdAt: 1,
  updatedAt: 1,
  protocol: {
    kind: 'five-three-one',
    configuredAt: 10,
    trainingMaxKg: {
      squat: 100,
      'bench-press': 100,
      deadlift: 100,
      'overhead-press': 100,
    },
  },
} as unknown as WorkoutProgram;

const fiveThreeOneProtocol = program.protocol as FiveThreeOneProtocol;

const completedProtocolSession = (id: string): WorkoutSessionLog => ({
  id,
  programId: program.id,
  programName: program.name,
  dayId: id,
  dayTitle: id,
  date: '2026-08-04',
  startedAt: 20,
  endedAt: 21,
  status: 'completed',
  notes: null,
  exerciseLogs: [],
  stats: { totalVolumeKg: 0, totalSets: 0, completedSets: 0, failedSets: 0, durationSeconds: 0 },
  protocolSession: { kind: 'five-three-one', cycle: 1, week: 1, trainingMaxKg: 100, isDeload: false },
});

const zeroWeightAssistance = (id: string, presetId: string, name: string) => ({
  id,
  presetId,
  name,
  sets: 3,
  reps: 10,
  setTargets: [10, 10, 10],
  setWeights: [0, 0, 0],
  weightKg: 0,
  restSeconds: 90,
  metricType: 'weight' as const,
  autoIncrementKg: 0,
  referenceResources: [],
});

describe('buildFiveThreeOneSessionPlan', () => {
  it('SBD 중 하나의 1RM으로 네 리프트 TM을 보수적으로 추정한다', () => {
    expect(estimateFiveThreeOneTrainingMaxes({ sourceLift: 'squat', oneRepMaxKg: 200 })).toEqual({
      squat: 180,
      'bench-press': 135,
      deadlift: 215,
      'overhead-press': 80,
    });
    expect(estimateFiveThreeOneTrainingMaxes({ sourceLift: 'bench-press', oneRepMaxKg: 100 })).toEqual({
      squat: 122.5,
      'bench-press': 90,
      deadlift: 145,
      'overhead-press': 55,
    });
  });

  it('0 이하 1RM으로는 TM을 추정하지 않는다', () => {
    expect(estimateFiveThreeOneTrainingMaxes({ sourceLift: 'deadlift', oneRepMaxKg: 0 })).toBeNull();
  });

  it('TM이 하나라도 비어 있는 5/3/1은 시작 전 설정이 필요하다', () => {
    expect(requiresFiveThreeOneTrainingMax(program)).toBe(false);
    expect(requiresFiveThreeOneTrainingMax({
      ...program,
      protocol: {
        ...fiveThreeOneProtocol,
        trainingMaxKg: { ...fiveThreeOneProtocol.trainingMaxKg, squat: 0 },
      },
    })).toBe(true);
    expect(requiresFiveThreeOneTrainingMax({ ...program, name: '일반 4분할', protocol: undefined })).toBe(false);
  });

  it('프로토콜이 빠진 기존 5/3/1 가져오기 데이터도 TM 설정 대상으로 복구한다', () => {
    const legacyImportedProgram = { ...program, protocol: undefined };

    expect(isFiveThreeOneProgram(legacyImportedProgram)).toBe(true);
    expect(requiresFiveThreeOneTrainingMax(legacyImportedProgram)).toBe(true);
  });

  it('가져오기 중 운동 구성이 누락됐더라도 이름이 5/3/1이면 TM 설정을 강제한다', () => {
    const incompleteLegacyProgram = { ...program, days: [], protocol: undefined };

    expect(isFiveThreeOneProgram(incompleteLegacyProgram)).toBe(true);
    expect(requiresFiveThreeOneTrainingMax(incompleteLegacyProgram)).toBe(true);
  });

  it('4대 메인 리프트만 TM 관리 대상으로 식별한다', () => {
    expect(isFiveThreeOneMainLift('squat')).toBe(true);
    expect(isFiveThreeOneMainLift('bench-press')).toBe(true);
    expect(isFiveThreeOneMainLift('deadlift')).toBe(true);
    expect(isFiveThreeOneMainLift('overhead-press')).toBe(true);
    expect(isFiveThreeOneMainLift('romanian-deadlift')).toBe(false);
    expect(isFiveThreeOneMainLift('plank')).toBe(false);
  });

  it('시작한 세션은 저장된 주차·회복 주 스냅샷으로 상태를 표시한다', () => {
    expect(
      getFiveThreeOneSessionStatusLabel({
        kind: 'five-three-one',
        cycle: 2,
        week: 4,
        trainingMaxKg: 105,
        isDeload: true,
      })
    ).toBe('2사이클 · 4주차 · 회복 주');
  });

  it('프로토콜 세션 네 번을 완료하면 2주차로 안내한다', () => {
    expect(getFiveThreeOneProgress({
      program,
      sessions: [
        completedProtocolSession('one'),
        completedProtocolSession('two'),
        completedProtocolSession('three'),
        completedProtocolSession('four'),
      ],
    })).toEqual({ cycle: 1, week: 2, completedSessionsInCycle: 4 });
  });

  it('메인 세트 최소 반복 실패로 재시도를 선택한 세션은 주차 진행에서 제외한다', () => {
    expect(
      getFiveThreeOneProgress({
        program,
        sessions: [
          completedProtocolSession('one'),
          completedProtocolSession('two'),
          completedProtocolSession('three'),
          {
            ...completedProtocolSession('failed-bench'),
            protocolSession: {
              ...completedProtocolSession('failed-bench').protocolSession!,
              minimumRepFailure: true,
            },
          },
        ],
      })
    ).toEqual({ cycle: 1, week: 1, completedSessionsInCycle: 3 });
  });

  it('5/3/1 메인 세트가 목표 반복에 미달하면 실패 리프트와 TM 하향값을 반환한다', () => {
    const failedSession: WorkoutSessionLog = {
      ...completedProtocolSession('failed-bench'),
      dayId: 'bench',
      exerciseLogs: [
        {
          id: 'log',
          programExerciseId: 'bench-main',
          name: '벤치 프레스',
          restSeconds: 180,
          metricType: 'weight',
          setLogs: [
            { id: 'one', setNumber: 1, targetReps: 3, actualReps: 3, targetWeightKg: 70, actualWeightKg: 70, status: 'completed' },
            { id: 'two', setNumber: 2, targetReps: 3, actualReps: 2, targetWeightKg: 80, actualWeightKg: 80, status: 'failed' },
          ],
        },
      ],
    };

    expect(getFiveThreeOneMainLiftFailure({ program, session: failedSession })).toMatchObject({
      lift: 'bench-press',
      label: '벤치 프레스',
    });
    expect(reduceFiveThreeOneTrainingMax(fiveThreeOneProtocol.trainingMaxKg, 'bench-press')).toMatchObject({
      'bench-press': 97.5,
    });
  });

  it('완료 세션 네 번 뒤 2주차 3/3/3+ 중량을 만든다', () => {
    const plan = buildFiveThreeOneSessionPlan({
      program,
      day: program.days[2],
      sessions: [
        completedProtocolSession('one'),
        completedProtocolSession('two'),
        completedProtocolSession('three'),
        completedProtocolSession('four'),
      ],
    });

    expect(plan).toMatchObject({ cycle: 1, week: 2, isDeload: false });
    expect(plan?.mainSetTargets).toEqual([3, 3, 3]);
    expect(plan?.mainSetWeights).toEqual([70, 80, 90]);
    expect(plan?.isAmrapSet).toEqual([false, false, true]);
  });

  it('바벨과 실제 원판 조합으로 만들 수 있는 중량을 메인 세트와 FSL에 사용한다', () => {
    const programWithActualEquipment = {
      ...program,
      settings: {
        equipment: {
          barbellWeight: 15.5,
          availablePlates: [20, 10, 5, 2.5, 1.25],
          minPlateWeight: 1.25,
        },
      },
      protocol: {
        ...fiveThreeOneProtocol,
        trainingMaxKg: {
          squat: 119,
          'bench-press': 119,
          deadlift: 119,
          'overhead-press': 119,
        },
      },
    } as WorkoutProgram;

    const plan = buildFiveThreeOneSessionPlan({
      program: programWithActualEquipment,
      day: programWithActualEquipment.days[2],
      sessions: [],
    });

    expect(plan?.mainSetWeights).toEqual([78, 90.5, 100.5]);
    expect(plan?.fsl?.weightKg).toBe(78);
  });

  it('회복 주가 아닌 날에는 첫 메인 세트 중량으로 FSL 5×5를 만든다', () => {
    const plan = buildFiveThreeOneSessionPlan({
      program,
      day: program.days[2],
      sessions: [
        completedProtocolSession('one'),
        completedProtocolSession('two'),
        completedProtocolSession('three'),
        completedProtocolSession('four'),
      ],
    });

    expect(plan?.fsl).toMatchObject({
      weightKg: 70,
      setTargets: [5, 5, 5, 5, 5],
      setWeights: [70, 70, 70, 70, 70],
      amrapSetIndexes: [false, false, false, false, false],
      autoIncrementKg: 0,
    });

    const plannedDay = applyFiveThreeOnePlanToDay(program.days[2], plan!);
    expect(plannedDay.exercises[1]).toMatchObject({
      presetId: 'bench-press',
      setTargets: [5, 5, 5, 5, 5],
      setWeights: [70, 70, 70, 70, 70],
    });
  });

  it('4주차 회복 주에는 FSL 보충 세트를 만들지 않는다', () => {
    const plan = buildFiveThreeOneSessionPlan({
      program,
      day: program.days[2],
      sessions: Array.from({ length: 12 }, (_, index) => completedProtocolSession(`session-${index}`)),
    });

    expect(plan).toMatchObject({ week: 4, isDeload: true });
    expect(plan?.fsl).toBeNull();
  });

  it('16개 세션 전체에서 주차별 메인·FSL 중량을 일관되게 만든다', () => {
    const expectations = [
      { week: 1, targets: [5, 5, 5], weights: [65, 75, 85], fslWeight: 65 },
      { week: 2, targets: [3, 3, 3], weights: [70, 80, 90], fslWeight: 70 },
      { week: 3, targets: [5, 3, 1], weights: [75, 85, 95], fslWeight: 75 },
      { week: 4, targets: [5, 5, 5], weights: [40, 50, 60], fslWeight: null },
    ] as const;

    for (let completedSessions = 0; completedSessions < 16; completedSessions += 1) {
      const plan = buildFiveThreeOneSessionPlan({
        program,
        day: program.days[2],
        sessions: Array.from({ length: completedSessions }, (_, index) => completedProtocolSession(`session-${index}`)),
      });
      const expected = expectations[Math.floor(completedSessions / 4)];

      expect(plan?.week).toBe(expected.week);
      expect(plan?.mainSetTargets).toEqual(expected.targets);
      expect(plan?.mainSetWeights).toEqual(expected.weights);
      expect(plan?.fsl?.setWeights?.[0] ?? null).toBe(expected.fslWeight);
    }
  });

  it('메인 리프트와 FSL에만 이전 기록을 우회하는 프로토콜 중량을 적용한다', () => {
    const plan = buildFiveThreeOneSessionPlan({
      program,
      day: program.days[2],
      sessions: [
        completedProtocolSession('one'),
        completedProtocolSession('two'),
        completedProtocolSession('three'),
        completedProtocolSession('four'),
      ],
    });

    expect(isFiveThreeOneProtocolManagedExercise(plan, 'bench-main')).toBe(true);
    expect(isFiveThreeOneProtocolManagedExercise(plan, 'bench-main-fsl')).toBe(true);
    expect(isFiveThreeOneProtocolManagedExercise(plan, 'bench-assistance')).toBe(false);
  });

  it('TM 설정만으로 모든 중량 보조운동의 시작 중량을 채운다', () => {
    const programWithAssistance = {
      ...program,
      protocol: {
        ...fiveThreeOneProtocol,
        trainingMaxKg: { squat: 100, 'bench-press': 80, deadlift: 120, 'overhead-press': 50 },
      },
      days: [
        {
          ...program.days[0],
          exercises: [
            program.days[0].exercises[0],
            zeroWeightAssistance('lateral-raise', 'shoulder-lateral-raise', '사이드 레터럴 레이즈'),
          ],
        },
        {
          ...program.days[1],
          exercises: [
            program.days[1].exercises[0],
            zeroWeightAssistance('front-squat', 'front-squat', '프론트 스쿼트'),
          ],
        },
        {
          ...program.days[2],
          exercises: [
            program.days[2].exercises[0],
            zeroWeightAssistance('dumbbell-bench', 'dumbbell-bench', '덤벨 벤치프레스'),
            zeroWeightAssistance('barbell-row', 'barbell-row', '바벨 로우'),
          ],
        },
        {
          ...program.days[3],
          exercises: [
            program.days[3].exercises[0],
            zeroWeightAssistance('romanian-deadlift', 'romanian-deadlift', '루마니안 데드리프트'),
          ],
        },
      ],
    } as unknown as WorkoutProgram;

    const expectedWeights = [
      { dayIndex: 0, exerciseId: 'lateral-raise', weightKg: 7.5, incrementKg: 1 },
      { dayIndex: 1, exerciseId: 'front-squat', weightKg: 50, incrementKg: 2.5 },
      { dayIndex: 2, exerciseId: 'dumbbell-bench', weightKg: 20, incrementKg: 2.5 },
      { dayIndex: 2, exerciseId: 'barbell-row', weightKg: 40, incrementKg: 2.5 },
      { dayIndex: 3, exerciseId: 'romanian-deadlift', weightKg: 60, incrementKg: 2.5 },
    ];

    expectedWeights.forEach(({ dayIndex, exerciseId, weightKg, incrementKg }) => {
      const plan = buildFiveThreeOneSessionPlan({ program: programWithAssistance, day: programWithAssistance.days[dayIndex], sessions: [] });
      const plannedDay = applyFiveThreeOnePlanToDay(programWithAssistance.days[dayIndex], plan!);
      const assistance = plannedDay.exercises.find((exercise) => exercise.id === exerciseId);

      expect(assistance).toMatchObject({
        weightKg,
        setWeights: [weightKg, weightKg, weightKg],
        autoIncrementKg: incrementKg,
      });
    });
  });

  it('TM을 저장하면 보조운동 시작 중량도 프로그램 편집값으로 저장한다', () => {
    const programWithEmptyRow = {
      ...program,
      protocol: {
        ...fiveThreeOneProtocol,
        trainingMaxKg: { squat: 100, 'bench-press': 80, deadlift: 120, 'overhead-press': 50 },
      },
      days: [
        ...program.days.slice(0, 2),
        {
          ...program.days[2],
          exercises: [
            program.days[2].exercises[0],
            zeroWeightAssistance('barbell-row', 'barbell-row', '바벨 로우'),
          ],
        },
        program.days[3],
      ],
    } as unknown as WorkoutProgram;

    const saved = applyFiveThreeOneAssistancePrescriptions(programWithEmptyRow);
    expect(saved.days[2].exercises[1]).toMatchObject({
      weightKg: 40,
      setWeights: [40, 40, 40],
      autoIncrementKg: 2.5,
    });
  });

  it('보조운동은 다음 사이클에 증가한 기준 TM으로 다시 계산한다', () => {
    const programWithRomanianDeadlift = {
      ...program,
      days: [
        ...program.days.slice(0, 3),
        {
          ...program.days[3],
          exercises: [
            program.days[3].exercises[0],
            zeroWeightAssistance('romanian-deadlift', 'romanian-deadlift', '루마니안 데드리프트'),
          ],
        },
      ],
    } as unknown as WorkoutProgram;

    const plan = buildFiveThreeOneSessionPlan({
      program: programWithRomanianDeadlift,
      day: programWithRomanianDeadlift.days[3],
      sessions: Array.from({ length: 16 }, (_, index) => completedProtocolSession(`session-${index}`)),
    });

    expect(plan?.snapshot).toMatchObject({ cycle: 2, trainingMaxKg: 105 });
    expect(plan?.assistancePrescriptions['romanian-deadlift']).toEqual({ weightKg: 52.5, autoIncrementKg: 2.5 });
  });

  it('보조운동 증량은 기본적으로 TM 연동이며 운동별 유지 선택을 기억한다', () => {
    expect(getFiveThreeOneAssistanceProgressionMode(program, 'romanian-deadlift')).toBe('tm');
    expect(
      getFiveThreeOneAssistanceProgressionMode(
        {
          ...program,
          protocol: {
            ...fiveThreeOneProtocol,
            assistanceProgressionByExerciseId: { 'romanian-deadlift': 'hold' },
          },
        },
        'romanian-deadlift'
      )
    ).toBe('hold');
  });

  it('보조운동 카드의 증량 설정과 해제는 운동별 정책으로 저장한다', () => {
    const held = setFiveThreeOneAssistanceProgressionMode(program, 'romanian-deadlift', 'hold');
    const restored = setFiveThreeOneAssistanceProgressionMode(held, 'romanian-deadlift', 'tm');

    expect(getFiveThreeOneAssistanceProgressionMode(held, 'romanian-deadlift')).toBe('hold');
    expect(getFiveThreeOneAssistanceProgressionMode(restored, 'romanian-deadlift')).toBe('tm');
  });

  it('모든 보조운동은 운동 방식에 맞는 증량 단위를 갖는다', () => {
    const assistanceProgram = {
      ...program,
      days: [
        { ...program.days[0], exercises: [program.days[0].exercises[0], zeroWeightAssistance('pull-up', 'pull-up', '풀업')] },
        { ...program.days[1], exercises: [program.days[1].exercises[0], zeroWeightAssistance('leg-raise', 'leg-raise', '레그 레이즈')] },
        program.days[2],
        { ...program.days[3], exercises: [program.days[3].exercises[0], { ...zeroWeightAssistance('plank', 'plank', '플랭크'), metricType: 'time', reps: 45, setTargets: [45, 45, 45] }] },
      ],
    } as unknown as WorkoutProgram;

    const pullUp = applyFiveThreeOnePlanToDay(assistanceProgram.days[0], buildFiveThreeOneSessionPlan({ program: assistanceProgram, day: assistanceProgram.days[0], sessions: [] })!).exercises.find((exercise) => exercise.id === 'pull-up');
    const legRaise = applyFiveThreeOnePlanToDay(assistanceProgram.days[1], buildFiveThreeOneSessionPlan({ program: assistanceProgram, day: assistanceProgram.days[1], sessions: [] })!).exercises.find((exercise) => exercise.id === 'leg-raise');
    const plank = applyFiveThreeOnePlanToDay(assistanceProgram.days[3], buildFiveThreeOneSessionPlan({ program: assistanceProgram, day: assistanceProgram.days[3], sessions: [] })!).exercises.find((exercise) => exercise.id === 'plank');

    expect(pullUp).toMatchObject({ metricType: 'reps', autoIncrementKg: 1 });
    expect(legRaise).toMatchObject({ metricType: 'reps', autoIncrementKg: 1 });
    expect(plank).toMatchObject({ metricType: 'time', autoIncrementSeconds: 5 });
  });

  it('16개 세션이 끝나면 다음 사이클 1주차로 돌아간다', () => {
    const plan = buildFiveThreeOneSessionPlan({
      program,
      day: program.days[3],
      sessions: Array.from({ length: 16 }, (_, index) => completedProtocolSession(`session-${index}`)),
    });

    expect(plan).toMatchObject({ cycle: 2, week: 1, isDeload: false });
    expect(plan?.mainSetTargets).toEqual([5, 5, 5]);
    expect(plan?.mainSetWeights).toEqual([67.5, 80, 90]);
    expect(plan?.snapshot.trainingMaxKg).toBe(105);
  });

  it('TM이 아직 없으면 세션 계획을 만들지 않는다', () => {
    const missingTm = {
      ...program,
      protocol: {
        ...fiveThreeOneProtocol,
        trainingMaxKg: { ...fiveThreeOneProtocol.trainingMaxKg, squat: 0 },
      },
    };

    expect(buildFiveThreeOneSessionPlan({ program: missingTm, day: missingTm.days[3], sessions: [] })).toBeNull();
  });

  it('계산한 메인 세트만 세션용 분할에 반영하고 일반 자동 증량을 끈다', () => {
    const plan = buildFiveThreeOneSessionPlan({
      program,
      day: program.days[2],
      sessions: [
        completedProtocolSession('one'),
        completedProtocolSession('two'),
        completedProtocolSession('three'),
        completedProtocolSession('four'),
      ],
    });
    const plannedDay = applyFiveThreeOnePlanToDay(program.days[2], plan!);

    expect(plannedDay.exercises[0]).toMatchObject({
      setTargets: [3, 3, 3],
      setWeights: [70, 80, 90],
      autoIncrementKg: 0,
      amrapSetIndexes: [false, false, true],
    });
  });
});
