import { createEmptyTrainingProfile, type TrainingProfile } from './trainingProfile';

export type BodyProfile = {
  id: string;
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPercent: number | null;
  restingHeartRate: number | null;
  trainingProfile: TrainingProfile;
  updatedAt: number;
};

type StoredBodyProfile = Omit<BodyProfile, 'trainingProfile'> & {
  trainingProfile?: TrainingProfile;
};

export const createEmptyProfile = (): BodyProfile => ({
  id: 'local-profile',
  heightCm: null,
  weightKg: null,
  bodyFatPercent: null,
  restingHeartRate: null,
  trainingProfile: createEmptyTrainingProfile(),
  updatedAt: Date.now(),
});

export const hydrateBodyProfile = (profile: StoredBodyProfile): BodyProfile => ({
  ...profile,
  trainingProfile: profile.trainingProfile ?? createEmptyTrainingProfile(),
});
