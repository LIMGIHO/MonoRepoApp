import { describe, expect, it } from 'vitest';
import { formatDownloadSize, getDownloadPercent } from './downloadProgress';

describe('AI 모델 다운로드 진행률', () => {
  it('전체 바이트와 받은 바이트로 진행률을 계산한다', () => {
    expect(getDownloadPercent(25 * 1024 * 1024, 100 * 1024 * 1024)).toBe(25);
    expect(getDownloadPercent(120, 100)).toBe(100);
  });

  it('사용자가 읽을 수 있는 MB 단위로 모델 용량을 표시한다', () => {
    expect(formatDownloadSize(0)).toBe('0 MB');
    expect(formatDownloadSize(25 * 1024 * 1024)).toBe('25.0 MB');
  });
});
