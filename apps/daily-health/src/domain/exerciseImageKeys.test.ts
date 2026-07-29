import { describe, expect, it } from 'vitest';

import { resolveExerciseImageKey } from './exerciseImageKeys';

describe('운동 이미지 키 해석', () => {
  it('기존 5/3/1의 임시 하체 이미지를 실제 운동 이미지로 보정한다', () => {
    expect(resolveExerciseImageKey({ imageKey: 'legs', presetId: 'romanian-deadlift' })).toBe('deadlift');
    expect(resolveExerciseImageKey({ imageKey: 'legs', presetId: 'front-squat' })).toBe('squat');
  });
});
