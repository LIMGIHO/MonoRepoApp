import type { WorkoutProgram } from '../entities/program';

export const STRENGTH_CYCLE_PROGRAM_NAME = 'Strength Cycle 4주 · 첫 세트 보충 5×5';

const LEGACY_OFFICIAL_PROGRAM_NAMES = new Set([
  '5/3/1 근력 4일',
  '5/3/1 FSL 5×5 근력 4일',
]);

export const refreshStrengthCyclePresentation = (program: WorkoutProgram): WorkoutProgram => {
  if (program.protocol?.kind !== 'five-three-one' || !LEGACY_OFFICIAL_PROGRAM_NAMES.has(program.name)) {
    return program;
  }

  return { ...program, name: STRENGTH_CYCLE_PROGRAM_NAME };
};
