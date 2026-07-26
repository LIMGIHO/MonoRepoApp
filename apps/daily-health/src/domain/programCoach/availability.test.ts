import { describe, expect, it } from 'vitest';
import { shouldShowCoachEntry, shouldStartCoachModelDownload, toCoachAvailability } from './availability';

describe('온디바이스 AI 가용성', () => {
  it('지원되지 않는 기기에서는 기능을 숨긴다', () => {
    expect(toCoachAvailability('UNAVAILABLE')).toEqual({ available: false, downloadable: false });
  });

  it('다운로드 가능한 기기는 동의 후 모델 설치 대상으로 표시한다', () => {
    expect(toCoachAvailability('DOWNLOADABLE')).toEqual({ available: false, downloadable: true });
  });

  it('Wi-Fi에서 다운로드 가능한 모델은 자동 다운로드 대상으로 판단한다', () => {
    expect(shouldStartCoachModelDownload('DOWNLOADABLE', true)).toBe(true);
    expect(shouldStartCoachModelDownload('DOWNLOADABLE', false)).toBe(false);
    expect(shouldStartCoachModelDownload('PREPARING', true)).toBe(false);
  });

  it('지원, 다운로드 또는 초기 준비 중인 기기에서 AI 도우미 진입을 노출한다', () => {
    expect(shouldShowCoachEntry(undefined)).toBe(false);
    expect(shouldShowCoachEntry('UNAVAILABLE')).toBe(false);
    expect(shouldShowCoachEntry('PREPARING')).toBe(true);
    expect(shouldShowCoachEntry('DOWNLOADABLE')).toBe(true);
    expect(shouldShowCoachEntry('DOWNLOADING')).toBe(true);
    expect(shouldShowCoachEntry('AVAILABLE')).toBe(true);
  });
});
