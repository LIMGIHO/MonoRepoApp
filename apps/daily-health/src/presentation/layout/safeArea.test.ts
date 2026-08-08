import { describe, expect, it } from 'vitest';
import { getBottomContentPadding } from './safeArea';

describe('getBottomContentPadding', () => {
  it('기본 여백과 시스템 하단 inset을 모두 확보한다', () => {
    expect(getBottomContentPadding(24, 0)).toBe(24);
    expect(getBottomContentPadding(24, 3)).toBe(24);
    expect(getBottomContentPadding(24, 24)).toBe(24);
    expect(getBottomContentPadding(24, 30)).toBe(30);
  });

  it('기본 여백이 없는 고정 하단 영역에도 최소 간격을 보장한다', () => {
    expect(getBottomContentPadding(0, 0)).toBe(16);
    expect(getBottomContentPadding(0, 8)).toBe(16);
    expect(getBottomContentPadding(0, 24)).toBe(24);
  });
});
