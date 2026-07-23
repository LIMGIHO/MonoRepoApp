import { describe, expect, it } from 'vitest';
import { selectProgramTemplate } from './templateSelection';

describe('프로그램 템플릿 선택', () => {
  it('주 3회 이하 근력 목표와 바벨 장비에는 5x5를 선택한다', () => {
    expect(selectProgramTemplate({
      equipment: ['barbell'],
      goal: 'strength',
      sessionsPerWeek: 3,
      sessionMinutes: 60,
      experience: 'intermediate',
      excludedPresetIds: [],
    })).toBe('stronglifts-5x5-v1');
  });

  it('주 4회 근비대 목표에는 상하체 템플릿을 선택한다', () => {
    expect(selectProgramTemplate({
      equipment: ['barbell', 'dumbbell'],
      goal: 'hypertrophy',
      sessionsPerWeek: 4,
      sessionMinutes: 70,
      experience: 'intermediate',
      excludedPresetIds: [],
    })).toBe('upper-lower-hypertrophy-v1');
  });
});
