import { describe, expect, it } from 'vitest';

import { getExerciseDetail } from './exerciseDetails';

describe('getExerciseDetail', () => {
  it('프리셋 ID로 벤치 프레스의 검증된 핵심 정보를 반환한다', () => {
    expect(getExerciseDetail({ presetId: 'bench-press' })).toMatchObject({
      primaryTargets: ['대흉근'],
      secondaryTargets: ['삼두근', '전면 삼각근'],
    });
    expect(getExerciseDetail({ presetId: 'bench-press' })?.purpose).toContain('수평 밀기');
  });

  it('운동 기록에 남은 프리셋 이름으로도 같은 정보를 반환한다', () => {
    expect(getExerciseDetail({ name: '바벨 스쿼트' })).toMatchObject({
      primaryTargets: ['대퇴사두근', '대둔근'],
    });
    expect(getExerciseDetail({ name: '바벨 스쿼트' })?.purpose).toContain('무릎과 엉덩관절을 함께 펴는');
  });

  it('알 수 없는 커스텀 운동에는 타깃 부위를 추측하지 않는다', () => {
    expect(getExerciseDetail({ name: '내가 만든 운동' })).toBeNull();
  });

  it('데드리프트에는 척추 중립을 안내하는 안전 포인트를 제공한다', () => {
    expect(getExerciseDetail({ presetId: 'deadlift', name: '데드리프트' })?.safetyCue).toContain('척추');
  });

  it.each([
    ['오버헤드 프레스 FSL 5×5', '전면 삼각근'],
    ['데드리프트 FSL 5×5', '대둔근'],
    ['벤치 프레스 FSL 5×5', '대흉근'],
    ['바벨 스쿼트 FSL 5×5', '대퇴사두근'],
    ['바벨 스쿼트 첫 세트 보충 5×5', '대퇴사두근'],
  ])('기존 기록의 %s도 원본 운동 설명을 표시한다', (name, primaryTarget) => {
    expect(getExerciseDetail({ name })?.primaryTargets).toContain(primaryTarget);
  });
});
