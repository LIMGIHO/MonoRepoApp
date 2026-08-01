import { describe, expect, it } from 'vitest';

import { getPlaylistItemAuthorText } from './playlistItemPresentation';

describe('getPlaylistItemAuthorText', () => {
  it('작성자가 있으면 목록에서 구분할 수 있게 작성자 표기를 만든다', () => {
    expect(getPlaylistItemAuthorText('아담여인')).toBe('작성자 · 아담여인');
  });

  it('작성자 정보가 없으면 보조 문구를 표시하지 않는다', () => {
    expect(getPlaylistItemAuthorText('')).toBeNull();
  });
});
