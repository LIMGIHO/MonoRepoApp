import { describe, expect, it } from 'vitest';
import { getCoachExerciseCatalog, getMissingCoachExerciseImages } from './coachExerciseCatalog';

describe('AI 운동 카탈로그', () => {
  it('이미지가 연결된 프리셋만 AI 선택 후보로 제공한다', () => {
    const ids = getCoachExerciseCatalog().map((exercise) => exercise.presetId);

    expect(ids).toContain('squat');
    expect(ids).not.toContain('lat-pulldown');
    expect(ids).not.toContain('dumbbell-bench');
  });

  it('추가 이미지가 필요한 프리셋을 콘텐츠 보완 목록으로 제공한다', () => {
    expect(getMissingCoachExerciseImages().map((exercise) => exercise.presetId)).toEqual([
      'lat-pulldown',
      'dumbbell-bench',
    ]);
  });
});
