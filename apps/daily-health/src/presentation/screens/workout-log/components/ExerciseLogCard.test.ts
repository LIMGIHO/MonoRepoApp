import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/workout-log/components/ExerciseLogCard.tsx', 'utf8');

describe('ExerciseLogCard 세트 원형 버튼 크기', () => {
  it('세트 완료 상태나 그리드 폭에 따라 원형 크기를 다시 계산하지 않는다', () => {
    expect(source).toContain('const circleLayout = layout;');
    expect(source).not.toContain('resolveMeasuredSetCircleLayout(measuredGridWidth, layout)');
  });
});
