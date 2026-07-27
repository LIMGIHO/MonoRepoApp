import { describe, expect, it } from 'vitest';

import type { WorkoutProgram } from '../entities/program';
import type { TrainingProfile } from '../entities/trainingProfile';
import type { WorkoutSessionLog } from '../entities/workoutLog';

type CoachContextInput = {
  program: WorkoutProgram;
  trainingProfile: TrainingProfile;
  sessions: WorkoutSessionLog[];
  conversation: Array<{ role: 'user' | 'coach'; text: string }>;
};

type CoachContextModule = {
  buildCoachContext?: (input: CoachContextInput) => unknown;
};

const program = {
  id: 'program-1',
  name: '테스트 프로그램',
  splitCount: 1,
  settings: {} as WorkoutProgram['settings'],
  createdAt: 1,
  updatedAt: 1,
  days: [{
    id: 'day-1',
    title: '상체',
    order: 0,
    exercises: [{
      id: 'exercise-1',
      presetId: 'bench-press',
      name: '벤치 프레스',
      sets: 3,
      reps: 5,
      setTargets: [5, 5, 5],
      setWeights: [80, 82.5, 82.5],
      weightKg: 80,
      restSeconds: 180,
      autoIncrementKg: 2.5,
      referenceResources: [],
    }],
  }],
} as WorkoutProgram;

const trainingProfile: TrainingProfile = {
  equipment: ['barbell'],
  goal: 'strength',
  sessionsPerWeek: 3,
  sessionMinutes: 70,
  experience: 'intermediate',
  excludedPresetIds: ['burpees'],
};

const session = (id: string, startedAt: number, status: WorkoutSessionLog['status'] = 'completed'): WorkoutSessionLog => ({
  id,
  programId: 'program-1',
  programName: '테스트 프로그램',
  dayId: 'day-1',
  dayTitle: '상체',
  date: `2026-07-${String(startedAt).padStart(2, '0')}`,
  startedAt,
  status,
  notes: 'private session note',
  perceivedIntensity: 'hard',
  wearableMetrics: { averageHeartRate: 140, calories: 500 },
  exerciseLogs: [{
    id: `${id}-exercise`,
    programExerciseId: 'exercise-1',
    name: '벤치 프레스',
    notes: 'private exercise note',
    restSeconds: 180,
    metricType: 'weight',
    setLogs: [{
      id: `${id}-set`,
      setNumber: 1,
      targetReps: 5,
      targetWeightKg: 80,
      actualReps: 4,
      actualWeightKg: 80,
      status: 'failed',
      note: 'private set note',
    }],
  }],
  stats: { totalVolumeKg: 320, totalSets: 3, completedSets: 2, failedSets: 1, durationSeconds: 3600 },
});

describe('AI 코치 기록 컨텍스트', () => {
  it('선택 프로그램의 최근 완료 기록만 최소 데이터로 요약한다', async () => {
    const modulePath = './coachContext';
    const contextModule = await import(modulePath).catch(() => ({})) as CoachContextModule;

    expect(contextModule.buildCoachContext).toBeTypeOf('function');
    if (!contextModule.buildCoachContext) return;

    const context = contextModule.buildCoachContext({
      program,
      trainingProfile,
      sessions: [
        session('other-program', 99),
        ...Array.from({ length: 7 }, (_, index) => session(`completed-${index + 1}`, index + 1)),
        session('in-progress', 100, 'in-progress'),
      ].map((item) => item.id === 'other-program' ? { ...item, programId: 'other-program' } : item),
      conversation: Array.from({ length: 10 }, (_, index) => ({ role: index % 2 === 0 ? 'user' as const : 'coach' as const, text: `message-${index}` })),
    }) as {
      recentSessions: Array<{ id: string; status: string }>;
      conversation: Array<{ text: string }>;
    };

    expect(context.recentSessions.map((item) => item.id)).toEqual([
      'completed-7', 'completed-6', 'completed-5', 'completed-4', 'completed-3', 'completed-2',
    ]);
    expect(context.conversation.map((item) => item.text)).toEqual([
      'message-2', 'message-3', 'message-4', 'message-5', 'message-6', 'message-7', 'message-8', 'message-9',
    ]);
    expect(JSON.stringify(context)).not.toContain('private');
    expect(JSON.stringify(context)).not.toContain('wearableMetrics');
  });
});
