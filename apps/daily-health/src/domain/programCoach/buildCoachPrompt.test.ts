import { describe, expect, it } from 'vitest';
import { buildCoachPrompt } from './buildCoachPrompt';

describe('AI 도우미 프롬프트', () => {
  it('현재 프로그램과 사용자 요청을 제한된 JSON 계약으로 전달한다', () => {
    const prompt = buildCoachPrompt({ programName: 'StrongLifts 5x5', exerciseIds: ['squat', 'bench-press'], userMessage: '벤치를 더 근력 위주로 바꾸고 싶어' });
    expect(prompt).toContain('JSON만');
    expect(prompt).toContain('bench-press');
    expect(prompt).toContain('3x5');
  });
});
