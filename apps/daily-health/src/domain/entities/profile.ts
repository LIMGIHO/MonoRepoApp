export type BodyProfile = {
  id: string;
  heightCm: number | null;
  weightKg: number | null;
  bodyFatPercent: number | null;
  restingHeartRate: number | null;
  updatedAt: number;
};

export const createEmptyProfile = (): BodyProfile => ({
  id: 'local-profile',
  heightCm: null,
  weightKg: null,
  bodyFatPercent: null,
  restingHeartRate: null,
  updatedAt: Date.now(),
});
