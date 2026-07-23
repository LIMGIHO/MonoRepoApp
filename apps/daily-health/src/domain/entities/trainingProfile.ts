export type TrainingEquipment =
  | 'barbell'
  | 'machine'
  | 'dumbbell'
  | 'cable'
  | 'kettlebell'
  | 'bodyweight';

export type TrainingGoal = 'hypertrophy' | 'strength' | 'endurance' | 'fatLoss';

export type TrainingExperience = 'beginner' | 'intermediate' | 'advanced';

export interface TrainingProfile {
  equipment: TrainingEquipment[];
  goal: TrainingGoal | null;
  sessionsPerWeek: number | null;
  sessionMinutes: number | null;
  experience: TrainingExperience | null;
  excludedPresetIds: string[];
}

export const createEmptyTrainingProfile = (): TrainingProfile => ({
  equipment: [],
  goal: null,
  sessionsPerWeek: null,
  sessionMinutes: null,
  experience: null,
  excludedPresetIds: [],
});

export const isTrainingProfileComplete = (profile: TrainingProfile): boolean =>
  profile.equipment.length > 0 &&
  profile.goal !== null &&
  profile.sessionsPerWeek !== null &&
  profile.sessionMinutes !== null;
