import { describe, expect, it } from 'vitest';

import type { ProgramDay, ProgramExercise, ProgramSettings } from '../entities/program';
import { applyCoachChangeToDays, buildEditingProgram } from './editingProgram';

// 이 함수들은 설정 내용을 읽지 않으므로 형태만 맞춘다.
const settings = (): ProgramSettings => ({} as ProgramSettings);

const exercise = (overrides: Partial<ProgramExercise> = {}): ProgramExercise => ({
  id: 'exercise-1',
  presetId: 'bench-press',
  name: '벤치 프레스',
  sets: 3,
  reps: 8,
  setTargets: [8, 8, 8],
  setWeights: [40, 40, 40],
  restSeconds: 90,
  weightKg: 40,
  referenceResources: [],
  autoIncrementKg: 2.5,
  metricType: 'weight',
  ...overrides,
});

const days = (): ProgramDay[] => [
  { id: 'day-1', title: 'Day 1', order: 0, exercises: [exercise()] },
];

describe('buildEditingProgram', () => {
  it('편집 중인 화면 상태를 코치가 읽을 수 있는 프로그램 형태로 만든다', () => {
    const program = buildEditingProgram({
      id: 'program-1',
      name: '내 프로그램',
      splitCount: 2,
      days: days(),
      settings: settings(),
    });

    expect(program.id).toBe('program-1');
    expect(program.name).toBe('내 프로그램');
    expect(program.splitCount).toBe(2);
    expect(program.days[0].exercises[0].name).toBe('벤치 프레스');
  });

  it('아직 저장하지 않은 새 프로그램도 다룰 수 있다', () => {
    const program = buildEditingProgram({
      id: null,
      name: '',
      splitCount: 1,
      days: [],
      settings: settings(),
    });

    // 저장 전에는 기록이 붙을 수 없으므로, 실제 세션과 겹치지 않는 id면 충분하다.
    expect(program.id).toBeTruthy();
    expect(program.name).toBe('새 프로그램');
    expect(program.days).toEqual([]);
  });
});

describe('applyCoachChangeToDays', () => {
  it('partial 제안을 해당 운동에만 반영한다', () => {
    const result = applyCoachChangeToDays(days(), {
      type: 'partial',
      presetId: 'bench-press',
      sets: 5,
      reps: 5,
      restSeconds: 180,
      autoIncrementKg: 5,
      summary: '벤치를 근력 위주로',
    });

    const updated = result[0].exercises[0];
    expect(updated.sets).toBe(5);
    expect(updated.reps).toBe(5);
    expect(updated.setTargets).toEqual([5, 5, 5, 5, 5]);
    expect(updated.restSeconds).toBe(180);
    expect(updated.autoIncrementKg).toBe(5);
  });

  it('partial 반영 시 기존 세트 중량을 유지하고 늘어난 세트는 마지막 중량을 잇는다', () => {
    const result = applyCoachChangeToDays(days(), {
      type: 'partial',
      presetId: 'bench-press',
      sets: 5,
      reps: 5,
      restSeconds: 180,
      autoIncrementKg: 5,
      summary: '세트 늘리기',
    });

    expect(result[0].exercises[0].setWeights).toEqual([40, 40, 40, 40, 40]);
  });

  it('휴식·증량을 지정하지 않은 제안은 기존 설정을 그대로 둔다', () => {
    // 반복만 바꿔달라고 했는데 휴식 시간이 초기화되면 안 된다.
    const result = applyCoachChangeToDays(days(), {
      type: 'partial',
      presetId: 'bench-press',
      sets: 3,
      reps: 10,
      summary: '반복만 늘리기',
    });

    const updated = result[0].exercises[0];
    expect(updated.reps).toBe(10);
    expect(updated.restSeconds).toBe(90);
    expect(updated.autoIncrementKg).toBe(2.5);
  });

  it('replace 제안으로 운동을 바꾸되 세트 구성은 유지한다', () => {
    const result = applyCoachChangeToDays(days(), {
      type: 'replace',
      fromPresetId: 'bench-press',
      toPresetId: 'dumbbell-bench',
      summary: '벤치를 덤벨로',
    });

    const updated = result[0].exercises[0];
    expect(updated.presetId).toBe('dumbbell-bench');
    expect(updated.name).not.toBe('벤치 프레스');
    // 프로그래밍(세트·반복·휴식)은 그대로 이어간다.
    expect(updated.sets).toBe(3);
    expect(updated.reps).toBe(8);
    expect(updated.restSeconds).toBe(90);
  });

  it('add 제안으로 지정한 요일에 카탈로그 운동을 추가한다', () => {
    const result = applyCoachChangeToDays(days(), {
      type: 'add',
      dayTitle: 'Day 1',
      presetId: 'barbell-row',
      sets: 3,
      reps: 10,
      restSeconds: 90,
      summary: '등 볼륨 보강',
    }, () => 'exercise-new');

    expect(result[0].exercises).toHaveLength(2);
    expect(result[0].exercises[1]).toMatchObject({
      id: 'exercise-new',
      presetId: 'barbell-row',
      sets: 3,
      reps: 10,
      setTargets: [10, 10, 10],
      restSeconds: 90,
      weightKg: 0,
    });
  });

  it('바꿀 운동이 프로그램에 없으면 알려준다', () => {
    expect(() =>
      applyCoachChangeToDays(days(), {
        type: 'partial',
        presetId: 'squat',
        sets: 5,
        reps: 5,
        restSeconds: 180,
        autoIncrementKg: 5,
        summary: '없는 운동',
      })
    ).toThrow();
  });
});
