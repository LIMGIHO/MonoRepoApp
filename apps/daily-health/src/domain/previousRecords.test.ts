import { describe, expect, it } from 'vitest';

import type { WorkoutExerciseLog, WorkoutSessionLog, WorkoutSetLog } from './entities/workoutLog';
import { findPreviousExerciseRecords, getPreviousSetVisualState } from './previousRecords';

const setLog = (overrides: Partial<WorkoutSetLog> & { setNumber: number }): WorkoutSetLog => ({
  id: `set-${overrides.setNumber}`,
  targetReps: 5,
  targetWeightKg: 20,
  actualReps: 5,
  actualWeightKg: 20,
  status: 'completed',
  ...overrides,
});

const exerciseLog = (overrides: Partial<WorkoutExerciseLog> = {}): WorkoutExerciseLog => ({
  id: 'exercise-instance-1',
  programExerciseId: 'program-exercise-squat',
  name: '바벨 스쿼트',
  restSeconds: 180,
  metricType: 'weight',
  setLogs: [setLog({ setNumber: 1 }), setLog({ setNumber: 2 })],
  ...overrides,
});

const session = (overrides: Partial<WorkoutSessionLog> = {}): WorkoutSessionLog => ({
  id: 'session-prev',
  programId: 'program-1',
  programName: '프로그램',
  dayId: 'day-1',
  dayTitle: 'Day 1',
  date: '2026-07-19',
  startedAt: 1,
  endedAt: 2,
  status: 'completed',
  exerciseLogs: [exerciseLog()],
  stats: { totalVolumeKg: 0, totalSets: 0, completedSets: 0, failedSets: 0, durationSeconds: 0 },
  ...overrides,
});

describe('findPreviousExerciseRecords', () => {
  it('programExerciseId로 같은 운동을 찾아 세트별 실제 기록을 돌려준다', () => {
    const records = findPreviousExerciseRecords(session(), 'program-exercise-squat');

    expect(records).toEqual([
      { setNumber: 1, weightKg: 20, reps: 5, status: 'completed' },
      { setNumber: 2, weightKg: 20, reps: 5, status: 'completed' },
    ]);
  });

  it('세션별로 달라지는 인스턴스 id가 아니라 programExerciseId로 매칭한다', () => {
    const prev = session({
      exerciseLogs: [exerciseLog({ id: 'completely-different-instance-id' })],
    });

    expect(findPreviousExerciseRecords(prev, 'program-exercise-squat')).toHaveLength(2);
  });

  it('수행하지 않은 세트(pending/skipped)는 제외한다', () => {
    const prev = session({
      exerciseLogs: [
        exerciseLog({
          setLogs: [
            setLog({ setNumber: 1 }),
            setLog({ setNumber: 2, status: 'pending', actualReps: 0, actualWeightKg: 0 }),
            setLog({ setNumber: 3, status: 'skipped', actualReps: 0, actualWeightKg: 0 }),
          ],
        }),
      ],
    });

    expect(findPreviousExerciseRecords(prev, 'program-exercise-squat')).toEqual([
      { setNumber: 1, weightKg: 20, reps: 5, status: 'completed' },
    ]);
  });

  it('실패한 세트는 기록으로 남긴다', () => {
    const prev = session({
      exerciseLogs: [
        exerciseLog({ setLogs: [setLog({ setNumber: 1, status: 'failed', actualReps: 3 })] }),
      ],
    });

    expect(findPreviousExerciseRecords(prev, 'program-exercise-squat')).toEqual([
      { setNumber: 1, weightKg: 20, reps: 3, status: 'failed' },
    ]);
  });

  it('세트 번호 순으로 정렬한다', () => {
    const prev = session({
      exerciseLogs: [
        exerciseLog({ setLogs: [setLog({ setNumber: 3 }), setLog({ setNumber: 1 }), setLog({ setNumber: 2 })] }),
      ],
    });

    expect(findPreviousExerciseRecords(prev, 'program-exercise-squat').map((r) => r.setNumber)).toEqual([1, 2, 3]);
  });

  it('세션이 없거나 해당 운동이 없으면 빈 배열을 돌려준다', () => {
    expect(findPreviousExerciseRecords(null, 'program-exercise-squat')).toEqual([]);
    expect(findPreviousExerciseRecords(session(), 'program-exercise-bench')).toEqual([]);
  });
});

describe('getPreviousSetVisualState', () => {
  it('실패 처리되었거나 목표 반복에 미달한 완료 세트를 실패 색상으로 분류한다', () => {
    expect(getPreviousSetVisualState(setLog({ setNumber: 1, status: 'failed', actualReps: 3 }))).toBe('failed');
    expect(getPreviousSetVisualState(setLog({ setNumber: 2, status: 'completed', actualReps: 3 }))).toBe('failed');
  });
});
