import { describe, expect, it } from 'vitest';
import { toCoachAvailability } from './availability';

describe('온디바이스 AI 가용성', () => {
  it('지원되지 않는 기기에서는 기능을 숨긴다', () => {
    expect(toCoachAvailability('UNAVAILABLE')).toEqual({ available: false, downloadable: false });
  });

  it('다운로드 가능한 기기는 동의 후 모델 설치 대상으로 표시한다', () => {
    expect(toCoachAvailability('DOWNLOADABLE')).toEqual({ available: false, downloadable: true });
  });
});
