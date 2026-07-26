import { describe, expect, it } from 'vitest';
import { shouldSuggestDeviceRestart } from './preparationStatus';

describe('AI 시스템 준비 상태', () => {
  it('5분 이상 준비 상태가 유지되면 기기 재시작 안내를 노출한다', () => {
    expect(shouldSuggestDeviceRestart(299)).toBe(false);
    expect(shouldSuggestDeviceRestart(300)).toBe(true);
  });
});
