import type { TrainingProfile } from '../entities/trainingProfile';

export type ProgramTemplateId =
  | 'stronglifts-5x5-v1'
  | 'upper-lower-hypertrophy-v1'
  | 'ppl-hypertrophy-v1'
  | 'five-three-one-strength-v1';

export const selectProgramTemplate = (profile: TrainingProfile): ProgramTemplateId => {
  if (profile.goal === 'strength' && profile.equipment.includes('barbell')) {
    return (profile.sessionsPerWeek ?? 3) <= 3
      ? 'stronglifts-5x5-v1'
      : 'five-three-one-strength-v1';
  }

  if (profile.goal === 'hypertrophy') {
    return (profile.sessionsPerWeek ?? 4) >= 5
      ? 'ppl-hypertrophy-v1'
      : 'upper-lower-hypertrophy-v1';
  }

  return 'upper-lower-hypertrophy-v1';
};
