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

  it('부분 변경과 추가 질문 응답을 파싱한다', () => {
    expect(parseCoachChangeRequest('{"type":"partial","presetId":"bench-press","sets":3,"reps":5,"restSeconds":240,"autoIncrementKg":2.5,"summary":"벤치를 3x5로 변경"}')).toMatchObject({ type: 'partial', presetId: 'bench-press', sets: 3, reps: 5 });
    expect(parseCoachChangeRequest('{"type":"question","question":"현재 5x5에서 실패 세트가 있나요?"}')).toEqual({ type: 'question', question: '현재 5x5에서 실패 세트가 있나요?' });
  });

  it('요청하지 않은 휴식·증량은 생략해도 부분 변경으로 받아들인다', () => {
    // "벤치를 3x8로" 같은 요청에는 모델이 휴식·증량을 지정할 근거가 없다.
    // 이 값을 필수로 요구하면 정상적인 응답까지 버리게 된다.
    expect(
      parseCoachChangeRequest('{"type":"partial","presetId":"bench-press","sets":3,"reps":8,"summary":"벤치를 3x8로 변경"}')
    ).toEqual({
      type: 'partial',
      presetId: 'bench-press',
      sets: 3,
      reps: 8,
      restSeconds: undefined,
      autoIncrementKg: undefined,
      summary: '벤치를 3x8로 변경',
    });
  });

  it('세트나 반복이 빠지면 여전히 거부한다', () => {
    expect(() =>
      parseCoachChangeRequest('{"type":"partial","presetId":"bench-press","reps":8,"summary":"세트 누락"}')
    ).toThrow();
  });

  it('모델이 JSON 코드 펜스를 붙여도 변경 요청을 파싱한다', () => {
    expect(parseCoachChangeRequest('```json\n{"type":"question","question":"현재 통증 강도를 알려주세요."}\n```')).toEqual({
      type: 'question',
      question: '현재 통증 강도를 알려주세요.',
    });
  });
});
