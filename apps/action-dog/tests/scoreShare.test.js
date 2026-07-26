import { describe, expect, it } from 'vitest';

import {
  PLAY_STORE_URL,
  SHARE_CACHE_PREFIX,
  buildShareCacheFileName,
  buildShareText,
  selectStaleShareFiles,
} from '../src/application/scoreShare';

describe('buildShareText', () => {
  it('점수와 Play 링크, 도전 링크를 포함한다', () => {
    const text = buildShareText(12345);
    expect(text).toContain('12345');
    expect(text).toContain('내 기록에 도전해보세요');
    expect(text).toContain(PLAY_STORE_URL);
    expect(text).toContain('actiondog://challenge?score=12345&v=1');
  });
});

describe('buildShareCacheFileName', () => {
  it('공유 캐시 prefix로 시작하고 png로 끝난다', () => {
    const name = buildShareCacheFileName(42);
    expect(name.startsWith(SHARE_CACHE_PREFIX)).toBe(true);
    expect(name.endsWith('.png')).toBe(true);
  });
});

describe('selectStaleShareFiles', () => {
  it('공유 캐시 파일만 골라 정리 대상으로 반환한다', () => {
    const files = [
      `${SHARE_CACHE_PREFIX}old-1.png`,
      `${SHARE_CACHE_PREFIX}old-2.png`,
      'other-file.png',
      'audio.mp3',
    ];
    expect(selectStaleShareFiles(files)).toEqual([
      `${SHARE_CACHE_PREFIX}old-1.png`,
      `${SHARE_CACHE_PREFIX}old-2.png`,
    ]);
  });

  it('keep로 지정한 파일은 제외한다', () => {
    const files = [`${SHARE_CACHE_PREFIX}a.png`, `${SHARE_CACHE_PREFIX}b.png`];
    expect(selectStaleShareFiles(files, `${SHARE_CACHE_PREFIX}b.png`)).toEqual([`${SHARE_CACHE_PREFIX}a.png`]);
  });

  it('빈 목록은 빈 배열', () => {
    expect(selectStaleShareFiles([])).toEqual([]);
  });
});
