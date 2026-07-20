import { describe, expect, it } from 'vitest';

import { getExerciseCardDescription } from './exerciseCardDescription';

describe('exercise card description', () => {
  it('keeps a trimmed exercise description for the action sheet', () => {
    expect(getExerciseCardDescription('  가슴 상부에 자극을 유지하세요.  ')).toBe('가슴 상부에 자극을 유지하세요.');
  });

  it('hides an empty exercise description', () => {
    expect(getExerciseCardDescription('   ')).toBeNull();
    expect(getExerciseCardDescription(null)).toBeNull();
  });
});
