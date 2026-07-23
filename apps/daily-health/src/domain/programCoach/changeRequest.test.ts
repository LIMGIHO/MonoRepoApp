import { describe, expect, it } from 'vitest';
import { parseCoachChangeRequest } from './changeRequest';

describe('AI 프로그램 변경 요청', () => {
  it('허용된 템플릿 변경 JSON을 파싱한다', () => {
    expect(parseCoachChangeRequest('{"type":"template","templateId":"upper-lower-hypertrophy-v1","summary":"근비대 중심으로 변경"}')).toEqual({
      type: 'template', templateId: 'upper-lower-hypertrophy-v1', summary: '근비대 중심으로 변경',
    });
  });

  it('카탈로그 밖 운동이나 손상된 응답은 거부한다', () => {
    expect(() => parseCoachChangeRequest('{"type":"replace","fromPresetId":"bench-press","toPresetId":"unknown"}')).toThrow();
    expect(() => parseCoachChangeRequest('운동을 바꿔드릴게요')).toThrow();
  });
});
