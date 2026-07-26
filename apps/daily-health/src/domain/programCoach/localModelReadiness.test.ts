import { describe, expect, it } from 'vitest';
import { shouldShowCoachEntry, toCoachEntryState } from './localModelReadiness';

describe('로컬 AI 모델 준비 상태', () => {
  it('저장 공간이 부족하면 모델이 없더라도 다운로드를 차단한다', () => {
    expect(toCoachEntryState({
      abiSupported: true,
      androidSupported: true,
      ramSupported: true,
      storageSupported: false,
    }, 'missing')).toEqual({ kind: 'blocked', reasons: ['STORAGE'] });
  });

  it('다운로드 중에도 AI 도우미 진입점을 유지한다', () => {
    expect(shouldShowCoachEntry({
      kind: 'downloading',
      bytesDownloaded: 100,
      bytesTotal: 200,
      bytesPerSecond: 50,
    })).toBe(true);
  });

  it('다운로드 전에는 배포된 Qwen 모델 용량과 고지를 보여준다', () => {
    expect(toCoachEntryState({
      abiSupported: true,
      androidSupported: true,
      ramSupported: true,
      storageSupported: true,
    }, 'missing')).toEqual({
      kind: 'missing',
      modelName: 'Qwen2.5 1.5B Instruct',
      bytesTotal: 1_597_931_520,
      noticeUrl: 'https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct',
    });
  });
});
