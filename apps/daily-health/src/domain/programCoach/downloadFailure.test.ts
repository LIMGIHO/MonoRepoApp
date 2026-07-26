import { describe, expect, it } from 'vitest';
import { toDownloadFailureCode } from './downloadFailure';

describe('toDownloadFailureCode', () => {
  it('네이티브 매니페스트 오류 코드를 보존한다', () => {
    expect(toDownloadFailureCode({ code: 'MANIFEST' })).toBe('MANIFEST');
  });

  it('알 수 없는 오류는 네트워크 오류로 처리한다', () => {
    expect(toDownloadFailureCode(new Error('connection reset'))).toBe('NETWORK');
  });
});
