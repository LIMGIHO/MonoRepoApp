import type { ExerciseMetricType, ProgramExercise, ProgramSettings, WorkoutProgram } from '../entities/program';
import { STRENGTH_CYCLE_PROGRAM_NAME } from './strengthCycle';

type CreateFiveThreeOneFslStarterProgramInput = {
  now: number;
  settings: ProgramSettings;
  createId: (prefix: string) => string;
};

type ExerciseInput = {
  presetId: string;
  name: string;
  sets: number;
  reps: number;
  restSeconds: number;
  imageKey: string;
  metricType?: ExerciseMetricType;
  notes?: string;
};

const createExercise = (
  input: ExerciseInput,
  createId: CreateFiveThreeOneFslStarterProgramInput['createId']
): ProgramExercise => ({
  id: createId('exercise'),
  presetId: input.presetId,
  name: input.name,
  sets: input.sets,
  reps: input.reps,
  setTargets: Array.from({ length: input.sets }, () => input.reps),
  setWeights: Array.from({ length: input.sets }, () => 0),
  weightKg: 0,
  restSeconds: input.restSeconds,
  imageKey: input.imageKey,
  notes: input.notes ?? null,
  offlineNotes: null,
  referenceResources: [],
  autoIncrementKg: 0,
  autoIncrementSeconds: 0,
  metricType: input.metricType ?? 'weight',
});

const createMainLift = (
  input: Pick<ExerciseInput, 'presetId' | 'name' | 'imageKey'>,
  createId: CreateFiveThreeOneFslStarterProgramInput['createId']
) =>
  createExercise(
    {
      ...input,
      sets: 3,
      reps: 5,
      restSeconds: 180,
      notes: '운동을 시작하면 입력한 TM과 현재 주차를 기준으로 메인 세트와 첫 세트 보충 5×5가 자동 계산됩니다.',
    },
    createId
  );

export const createFiveThreeOneFslStarterProgram = ({
  now,
  settings,
  createId,
}: CreateFiveThreeOneFslStarterProgramInput): WorkoutProgram => ({
  id: createId('program'),
  name: STRENGTH_CYCLE_PROGRAM_NAME,
  splitCount: 4,
  isDefault: true,
  createdAt: now,
  updatedAt: now,
  settings,
  protocol: {
    kind: 'five-three-one',
    configuredAt: now,
    trainingMaxKg: { squat: 0, 'bench-press': 0, deadlift: 0, 'overhead-press': 0 },
  },
  days: [
    {
      id: createId('day'),
      title: '오버헤드 프레스',
      order: 0,
      exercises: [
        createMainLift({ presetId: 'overhead-press', name: '오버헤드 프레스', imageKey: 'overhead-press' }, createId),
        createExercise({ presetId: 'pull-up', name: '풀업', sets: 3, reps: 8, restSeconds: 90, metricType: 'reps', imageKey: 'pull-up' }, createId),
        createExercise({ presetId: 'shoulder-lateral-raise', name: '레터럴 레이즈', sets: 3, reps: 15, restSeconds: 60, imageKey: 'shoulder-lateral-raise' }, createId),
      ],
    },
    {
      id: createId('day'),
      title: '데드리프트',
      order: 1,
      exercises: [
        createMainLift({ presetId: 'deadlift', name: '데드리프트', imageKey: 'deadlift' }, createId),
        createExercise({ presetId: 'front-squat', name: '프론트 스쿼트', sets: 3, reps: 8, restSeconds: 120, imageKey: 'front-squat' }, createId),
        createExercise({ presetId: 'leg-raise', name: '레그 레이즈', sets: 3, reps: 12, restSeconds: 60, metricType: 'reps', imageKey: 'leg-raise' }, createId),
      ],
    },
    {
      id: createId('day'),
      title: '벤치 프레스',
      order: 2,
      exercises: [
        createMainLift({ presetId: 'bench-press', name: '벤치 프레스', imageKey: 'bench-press' }, createId),
        createExercise({ presetId: 'dumbbell-bench', name: '덤벨 벤치프레스', sets: 3, reps: 10, restSeconds: 90, imageKey: 'dumbbell-bench' }, createId),
        createExercise({ presetId: 'barbell-row', name: '바벨 로우', sets: 3, reps: 10, restSeconds: 90, imageKey: 'barbell-row' }, createId),
      ],
    },
    {
      id: createId('day'),
      title: '스쿼트',
      order: 3,
      exercises: [
        createMainLift({ presetId: 'squat', name: '바벨 스쿼트', imageKey: 'squat' }, createId),
        createExercise({ presetId: 'romanian-deadlift', name: '루마니안 데드리프트', sets: 3, reps: 8, restSeconds: 120, imageKey: 'romanian-deadlift' }, createId),
        createExercise({ presetId: 'plank', name: '플랭크', sets: 3, reps: 45, restSeconds: 60, metricType: 'time', imageKey: 'plank' }, createId),
      ],
    },
  ],
});
