import { describe, expect, it } from 'vitest';

import { buildSinglePlaybackItem } from './playbackItems';

describe('buildSinglePlaybackItem', () => {
  it('본문을 네이티브 단일 글 낭독 항목으로 만든다', () => {
    expect(buildSinglePlaybackItem({ id: 'post-1', title: '첫 글', content: '19세기 AI' })).toMatchObject({
      id: 'post-1',
      title: '첫 글',
      utterances: ['십구 세기 에이 아이'],
    });
  });

  it('낭독할 본문이 없으면 null을 반환한다', () => {
    expect(buildSinglePlaybackItem({ id: 'post-1', title: '첫 글', content: '   ' })).toBeNull();
  });
});
