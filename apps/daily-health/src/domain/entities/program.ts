export type PresetExercise = {
  id: string;
  name: string;
  primaryMuscle: string;
  equipment: 'barbell' | 'dumbbell' | 'machine' | 'bodyweight' | 'cable' | 'kettlebell' | 'other';
  description?: string;
};

export type CustomExercise = {
  customId: string;
  name: string;
  notes?: string | null;
};

export type ExerciseReference = {
  id: string;
  label: string;
  url: string;
};

export type ExerciseMetricType = 'weight' | 'reps' | 'time';

export type ProgramExercise = {
  id: string;
  presetId?: string;
  customId?: string;
  name: string;
  sets: number;
  reps: number;
  setTargets?: number[];
  setWeights?: number[];
  amrapSetIndexes?: boolean[];
  restSeconds: number;
  weightKg: number;
  imageKey?: string;
  notes?: string | null;
  offlineNotes?: string | null;
  referenceResources: ExerciseReference[];
  autoIncrementKg?: number;
  autoIncrementSeconds?: number;
  metricType?: ExerciseMetricType;
};

export type ProgramDay = {
  id: string;
  title: string;
  order: number;
  exercises: ProgramExercise[];
};

export type ProgramFeedbackSettings = {
  voiceCues: boolean;
  haptics: boolean;
  hapticIntensity: 'light' | 'medium' | 'strong';
};

export type ProgramRestSettings = {
  autoStart: boolean;
  defaultSeconds: number;
  backgroundNotifications: boolean;
  extensionSeconds: number[];
};

export type ProgramOneHandSettings = {
  enabled: boolean;
  primaryHand: 'left' | 'right';
};

export type ProgramEquipmentSettings = {
  barbellWeight: number;
  availablePlates: number[];
  minPlateWeight?: number;
};

export type ProgramSettings = {
  feedback: ProgramFeedbackSettings;
  rest: ProgramRestSettings;
  oneHand: ProgramOneHandSettings;
  equipment: ProgramEquipmentSettings;
  autoProgressionEnabled: boolean;
};

export type ProgramOrigin = 'manual' | 'community' | 'ai';

export type FiveThreeOneLift = 'squat' | 'bench-press' | 'deadlift' | 'overhead-press';

export type StrongLiftsFiveByFiveLift = FiveThreeOneLift | 'barbell-row';

export type FiveThreeOneAssistanceProgressionMode = 'tm' | 'hold';

export type FiveThreeOneProtocol = {
  kind: 'five-three-one';
  trainingMaxKg: Record<FiveThreeOneLift, number>;
  configuredAt: number;
  /** 보조운동별 다음 사이클 TM 증량 반영 여부. 없는 운동은 TM 연동이 기본이다. */
  assistanceProgressionByExerciseId?: Record<string, FiveThreeOneAssistanceProgressionMode>;
};

export type StrongLiftsFiveByFiveProtocol = {
  kind: 'stronglifts-5x5';
  /** 운동별 1RM을 10RM 수준으로 환산한 첫 세션 중량. */
  startingWeightsKg: Record<StrongLiftsFiveByFiveLift, number>;
  configuredAt: number;
};

export type ProgramProtocol = FiveThreeOneProtocol | StrongLiftsFiveByFiveProtocol;

export type FiveThreeOneSessionSnapshot = {
  kind: 'five-three-one';
  cycle: number;
  week: 1 | 2 | 3 | 4;
  trainingMaxKg: number;
  isDeload: boolean;
  /** 최소 반복 실패 뒤 같은 주차·리프트 재시도를 선택한 완료 세션이다. */
  minimumRepFailure?: boolean;
};

export type AiProgramMetadata = {
  templateId: string;
  templateVersion: number;
  appliedAt: number;
  changes: string[];
};

export type WorkoutProgram = {
  id: string;
  name: string;
  splitCount: number;
  days: ProgramDay[];
  settings: ProgramSettings;
  isDefault?: boolean;
  origin?: ProgramOrigin;
  aiMetadata?: AiProgramMetadata;
  protocol?: ProgramProtocol;
  createdAt: number;
  updatedAt: number;
};

export type ProgramDraft = {
  id?: string;
  name: string;
  splitCount: number;
  days: ProgramDay[];
  settings?: ProgramSettings;
  isDefault?: boolean;
  origin?: ProgramOrigin;
  aiMetadata?: AiProgramMetadata;
  protocol?: ProgramProtocol;
};

export type ProgramSummary = Pick<WorkoutProgram, 'id' | 'name' | 'splitCount' | 'updatedAt' | 'isDefault'>;
