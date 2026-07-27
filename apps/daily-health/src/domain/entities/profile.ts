import { createEmptyTrainingProfile, type TrainingProfile } from './trainingProfile';

export type BodyProfile = {
  id: string;
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPercent: number | null;
  restingHeartRate: number | null;
  trainingProfile: TrainingProfile;
  aiCoachHistorySharingEnabled: boolean;
  updatedAt: number;
};

type StoredBodyProfile = Omit<BodyProfile, 'trainingProfile' | 'aiCoachHistorySharingEnabled'> & {
  trainingProfile?: TrainingProfile;
  aiCoachHistorySharingEnabled?: boolean;
};

export const createEmptyProfile = (): BodyProfile => ({
  id: 'local-profile',
  heightCm: null,
  weightKg: null,
  bodyFatPercent: null,
  restingHeartRate: null,
  trainingProfile: createEmptyTrainingProfile(),
  aiCoachHistorySharingEnabled: false,
  updatedAt: Date.now(),
});

export const hydrateBodyProfile = (profile: StoredBodyProfile): BodyProfile => ({
  ...profile,
  trainingProfile: profile.trainingProfile ?? createEmptyTrainingProfile(),
  aiCoachHistorySharingEnabled: profile.aiCoachHistorySharingEnabled ?? false,
});
