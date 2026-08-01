import { describe, expect, it } from 'vitest';

import { getMiniPlayerBottomOffset } from './readerMiniPlayerLayout';

describe('getMiniPlayerBottomOffset', () => {
  it('하단 안전 영역이 있으면 내비게이션 바 위에 여백을 더해 표시한다', () => {
    expect(getMiniPlayerBottomOffset(24)).toBe(36);
  });

  it('안전 영역이 없는 기기에서도 기본 여백을 유지한다', () => {
    expect(getMiniPlayerBottomOffset(0)).toBe(18);
  });
});
