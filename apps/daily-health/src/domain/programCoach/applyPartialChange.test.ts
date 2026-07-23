import { describe, expect, it } from 'vitest';
import { applyPartialChange } from './applyPartialChange';
import type { WorkoutProgram } from '../entities/program';

const program: WorkoutProgram = { id: 'p', name: '5x5', splitCount: 1, settings: {} as WorkoutProgram['settings'], createdAt: 1, updatedAt: 1, days: [{ id: 'd', title: 'A', order: 0, exercises: [{ id: 'e', presetId: 'bench-press', name: '벤치 프레스', sets: 5, reps: 5, setTargets: [5,5,5,5,5], setWeights: [60,60,60,60,60], weightKg: 0, restSeconds: 180, referenceResources: [], autoIncrementKg: 2.5, metricType: 'weight' }] }] };

describe('부분 프로그램 변경', () => {
  it('선택한 운동만 3x5 근력 설정으로 바꾸고 다른 운동은 유지한다', () => {
    const next = applyPartialChange(program, { presetId: 'bench-press', sets: 3, reps: 5, restSeconds: 240, autoIncrementKg: 2.5, summary: '벤치를 3x5로 변경' });
    expect(next.days[0].exercises[0]).toMatchObject({ sets: 3, reps: 5, setTargets: [5,5,5], setWeights: [60,60,60], restSeconds: 240, autoIncrementKg: 2.5 });
    expect(next.aiMetadata?.changes).toEqual(['벤치를 3x5로 변경']);
  });
});
