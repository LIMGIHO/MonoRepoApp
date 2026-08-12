import { describe, expect, it } from 'vitest';

import { getEmptyHint } from './hourglassEmptyHint';

describe('getEmptyHint', () => {
  it('teaches both gestures when both inputs are on', () => {
    const hint = getEmptyHint(true, true);

    expect(hint.title).toContain('뒤집으면');
    expect(hint.detail).toContain('위아래');
    expect(hint.detail).toContain('엎어');
  });

  it('never mentions a gesture the user turned off', () => {
    expect(getEmptyHint(false, true).detail).not.toContain('엎어');
    expect(getEmptyHint(true, false).detail).not.toContain('위아래');
    expect(getEmptyHint(true, false).detail).not.toContain('반 바퀴');
  });

  it('falls back to a plain empty line when no gesture is available', () => {
    expect(getEmptyHint(false, false)).toEqual({ title: '오늘 기록이 없어요.', detail: null });
  });
});
