import { describe, expect, it } from 'vitest';

import type { WorkoutProgram } from '../entities/program';
import type { WorkoutSessionLog } from '../entities/workoutLog';
import {
  buildStrongLiftsFiveByFivePlan,
  applyStrongLiftsStartingWeightsToProgram,
  estimateStrongLiftsStartingWeightsFromOneRepMax,
  estimateStrongLiftsStartingWeights,
  requiresStrongLiftsStartingWeights,
} from './strongLiftsFiveByFive';

const program = {
  id: 'stronglifts', name: 'StrongLifts 5x5', splitCount: 2, isDefault: true,
  settings: { equipment: { minPlateWeight: 0.5 } }, createdAt: 1, updatedAt: 1,
  days: [{ id: 'a', title: 'Workout A', order: 0, exercises: [{ id: 'a-squat', presetId: 'squat', name: '스쿼트', sets: 5, reps: 5, weightKg: 20, restSeconds: 180, referenceResources: [], autoIncrementKg: 2.5 }] }, { id: 'b', title: 'Workout B', order: 1, exercises: [{ id: 'b-squat', presetId: 'squat', name: '스쿼트', sets: 5, reps: 5, weightKg: 20, restSeconds: 180, referenceResources: [], autoIncrementKg: 2.5 }] }],
} as unknown as WorkoutProgram;

const session = (id: string, weight: number, reps: number): WorkoutSessionLog => ({
  id, programId: program.id, programName: program.name, dayId: 'a', dayTitle: 'Workout A', date: `2026-08-0${id}`, startedAt: Number(id), endedAt: Number(id), status: 'completed', notes: null,
  exerciseLogs: [{ id: `log-${id}`, programExerciseId: `a-squat-${id}`, presetId: 'squat', name: '스쿼트', restSeconds: 180, metricType: 'weight', setLogs: Array.from({ length: 5 }, (_, index) => ({ id: `${id}-${index}`, setNumber: index + 1, targetReps: 5, targetWeightKg: weight, actualReps: reps, actualWeightKg: weight, status: 'completed', note: null })) }],
  stats: { totalVolumeKg: 0, totalSets: 5, completedSets: 5, failedSets: reps < 5 ? 1 : 0, durationSeconds: 1 },
});

describe('StrongLifts 5×5 plan', () => {
  it('SBD 중 하나의 1RM으로 다섯 운동의 시작 중량을 자동 채운다', () => {
    expect(estimateStrongLiftsStartingWeightsFromOneRepMax({ sourceLift: 'squat', oneRepMaxKg: 100 })).toEqual({
      squat: 75,
      'bench-press': 56.5,
      'barbell-row': 45,
      'overhead-press': 34,
      deadlift: 90,
    });
  });

  it('운동별 1RM을 10RM 수준의 보수적인 시작 중량으로 환산한다', () => {
    expect(estimateStrongLiftsStartingWeights({
      squat: 100,
      'bench-press': 80,
      'barbell-row': 80,
      'overhead-press': 50,
      deadlift: 120,
    })).toEqual({
      squat: 75,
      'bench-press': 60,
      'barbell-row': 60,
      'overhead-press': 37.5,
      deadlift: 90,
    });
  });

  it('시작 중량이 저장되기 전에는 5×5 세션을 시작할 수 없게 표시한다', () => {
    expect(requiresStrongLiftsStartingWeights(program)).toBe(true);
    expect(requiresStrongLiftsStartingWeights({
      ...program,
      protocol: {
        kind: 'stronglifts-5x5',
        startingWeightsKg: {
          squat: 75,
          'bench-press': 60,
          'barbell-row': 60,
          'overhead-press': 37.5,
          deadlift: 90,
        },
        configuredAt: 1,
      },
    })).toBe(false);
  });

  it('첫 세션은 저장된 1RM 기반 시작 중량을 사용한다', () => {
    const configuredProgram = {
      ...program,
      protocol: {
        kind: 'stronglifts-5x5' as const,
        startingWeightsKg: {
          squat: 75,
          'bench-press': 60,
          'barbell-row': 60,
          'overhead-press': 37.5,
          deadlift: 90,
        },
        configuredAt: 1,
      },
    } as WorkoutProgram;

    const plan = buildStrongLiftsFiveByFivePlan({ program: configuredProgram, day: configuredProgram.days[0], sessions: [] });
    expect(plan?.prescriptions['a-squat'].weightKg).toBe(75);
  });

  it('시작 중량을 저장하면 프로그램 편집 카드의 중량과 세트 중량도 함께 갱신한다', () => {
    const updated = applyStrongLiftsStartingWeightsToProgram(program, {
      squat: 75,
      'bench-press': 60,
      'barbell-row': 50,
      'overhead-press': 37.5,
      deadlift: 90,
    });

    expect(updated.days[0].exercises[0]).toMatchObject({ weightKg: 75, setWeights: [75, 75, 75, 75, 75] });
  });

  it('A/B 사이에서도 같은 프리셋의 성공 중량을 운동별로 2.5kg 올린다', () => {
    const plan = buildStrongLiftsFiveByFivePlan({ program, day: program.days[1], sessions: [session('1', 20, 5)] });
    expect(plan?.prescriptions['b-squat'].weightKg).toBe(22.5);
  });

  it('같은 중량에서 3회 연속 실패하면 10% 디로드한다', () => {
    const plan = buildStrongLiftsFiveByFivePlan({ program, day: program.days[0], sessions: [session('1', 30, 4), session('2', 30, 4), session('3', 30, 4)] });
    expect(plan?.prescriptions['a-squat']).toMatchObject({ weightKg: 27, consecutiveFailures: 3, isDeload: true });
  });
});
