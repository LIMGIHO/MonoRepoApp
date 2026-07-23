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
};

export type ProgramSummary = Pick<WorkoutProgram, 'id' | 'name' | 'splitCount' | 'updatedAt' | 'isDefault'>;
