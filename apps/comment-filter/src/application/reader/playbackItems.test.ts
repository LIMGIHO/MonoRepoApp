import { describe, expect, it } from 'vitest';

import { buildNativePlaybackItems, buildSinglePlaybackItem } from './playbackItems';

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

describe('buildNativePlaybackItems', () => {
  const item = {
    url: 'https://m.blog.naver.com/sample/1',
    author: '작성자',
    addedAt: 1,
  };

  it('목록 순서를 유지하고 본문 없는 항목만 제외한다', () => {
    const items = buildNativePlaybackItems({
      items: [
        { ...item, id: 'post-1', title: '첫 글', content: '첫 본문' },
        { ...item, id: 'post-2', title: '빈 글', content: '  ' },
        { ...item, id: 'post-3', title: '셋째 글', content: '셋째 본문' },
      ],
      currentIndex: 0,
    });

    expect(items.map((entry) => entry.id)).toEqual(['post-1', 'post-3']);
    expect(items[0].transitionCue).toBeUndefined();
    expect(items[1].transitionCue).toBe('다음 글입니다. 셋째 글.');
  });
});
