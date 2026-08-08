import { describe, expect, it } from 'vitest';
import { formatCoachChoiceTurn, guidedCoachStartTurn } from './guidedConversation';

describe('선택형 AI 코치 대화', () => {
  it('선택한 항목을 다음 AI 턴의 명확한 대화 맥락으로 만든다', () => {
    expect(formatCoachChoiceTurn({ id: 'plateau', label: '중량 정체를 해결하고 싶어요' }))
      .toBe('선택: plateau — 중량 정체를 해결하고 싶어요');
  });

  it('첫 요청에서 현재 프로그램을 진단하는 질문을 요청한다', () => {
    expect(guidedCoachStartTurn).toContain('프로그램 점검');
  });
});
