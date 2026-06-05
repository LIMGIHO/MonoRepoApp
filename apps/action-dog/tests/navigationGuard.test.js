import { describe, expect, it } from 'vitest';

import { resolveGameBackAction } from '../src/application/navigationGuard';

describe('action-dog navigation guard', () => {
  it('게임 화면의 모든 상태에서 Android Back을 아무 동작 없이 소비한다', () => {
    expect(resolveGameBackAction('playing')).toBe('consume');
    expect(resolveGameBackAction('paused')).toBe('consume');
    expect(resolveGameBackAction('game_over')).toBe('consume');
  });
});
