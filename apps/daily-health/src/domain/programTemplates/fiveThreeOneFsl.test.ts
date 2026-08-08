import { describe, expect, it } from 'vitest';

import { createFiveThreeOneFslStarterProgram } from './fiveThreeOneFsl';

describe('Strength Cycle 기본 프로그램', () => {
  it('새 설치용으로 TM 설정 전의 4일 프로그램을 만든다', () => {
    const program = createFiveThreeOneFslStarterProgram({
      now: 1_700_000_000_000,
      settings: {
        autoProgressionEnabled: true,
        equipment: { barbellWeight: 20, availablePlates: [20, 10, 5, 2.5, 1.25], minPlateWeight: 0.5 },
        feedback: { voiceCues: true, haptics: true, hapticIntensity: 'medium' },
        oneHand: { enabled: true, primaryHand: 'right' },
        rest: { autoStart: true, defaultSeconds: 90, backgroundNotifications: true, extensionSeconds: [30, 60, 120] },
      },
      createId: (prefix) => `${prefix}-id`,
    });

    expect(program).toMatchObject({
      name: 'Strength Cycle 4주 · 첫 세트 보충 5×5',
      isDefault: true,
      splitCount: 4,
      protocol: {
        kind: 'five-three-one',
        trainingMaxKg: { squat: 0, 'bench-press': 0, deadlift: 0, 'overhead-press': 0 },
      },
    });
    expect(program.days.map((day) => day.title)).toEqual(['오버헤드 프레스', '데드리프트', '벤치 프레스', '스쿼트']);
    expect(program.days.flatMap((day) => day.exercises).every((exercise) => exercise.setWeights?.every((weight) => weight === 0))).toBe(true);
  });
});
