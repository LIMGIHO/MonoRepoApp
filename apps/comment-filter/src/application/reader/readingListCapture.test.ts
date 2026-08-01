import { describe, expect, it } from 'vitest';

import { shouldRetryReadingListContentExtraction } from './readingListCapture';

describe('shouldRetryReadingListContentExtraction', () => {
  it('본문이 늦게 렌더링되면 제한 횟수까지 다시 추출한다', () => {
    expect(shouldRetryReadingListContentExtraction(0)).toBe(true);
    expect(shouldRetryReadingListContentExtraction(9)).toBe(true);
  });

  it('반복 한도에 도달하면 재시도를 멈춘다', () => {
    expect(shouldRetryReadingListContentExtraction(10)).toBe(false);
  });
});
