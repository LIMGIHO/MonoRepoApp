import { describe, expect, it } from 'vitest';

import { resolveExerciseImageKey } from './exerciseImageKeys';

describe('운동 이미지 키 해석', () => {
  it('기존 5/3/1의 임시 하체 이미지를 실제 운동 이미지로 보정한다', () => {
    expect(resolveExerciseImageKey({ imageKey: 'legs', presetId: 'front-squat' })).toBe('squat');
  });

  it('런지는 범용 하체 이미지 대신 전용 이미지를 쓴다', () => {
    // 이미 배포된 프로그램에 'legs'가 저장돼 있어도 전용 이미지로 승격돼야 한다.
    expect(resolveExerciseImageKey({ imageKey: 'legs', presetId: 'lunge' })).toBe('lunge');
    expect(resolveExerciseImageKey({ presetId: 'lunge' })).toBe('lunge');
  });

  it('루마니안 데드리프트·힙 쓰러스트·인클라인 벤치는 전용 이미지를 쓴다', () => {
    expect(resolveExerciseImageKey({ imageKey: 'legs', presetId: 'romanian-deadlift' })).toBe('romanian-deadlift');
    expect(resolveExerciseImageKey({ imageKey: 'legs', presetId: 'hip-thrust' })).toBe('hip-thrust');
    expect(resolveExerciseImageKey({ imageKey: 'push', presetId: 'incline-bench' })).toBe('incline-bench-press');
  });
});
