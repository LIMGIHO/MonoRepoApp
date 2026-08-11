import { describe, expect, it } from 'vitest';

import { resolveHeroTextLayout } from './heroTextLayout';

/**
 * 히어로 카드는 모든 폭에서 세로로 쌓인다. 인사말과 최근 프로그램 이름이
 * 카드 전폭을 쓰므로, 폭에 따라 줄 수를 달리 잡을 이유가 없다.
 */
describe('resolveHeroTextLayout', () => {
  it('인사말을 두 줄까지 보여준다', () => {
    [320, 360, 412, 600, 900].forEach((width) => {
      expect(resolveHeroTextLayout(width).greetingLines).toBe(2);
    });
  });

  it('최근 프로그램 이름을 두 줄까지 보여준다', () => {
    [320, 360, 412, 600, 900].forEach((width) => {
      expect(resolveHeroTextLayout(width).programLines).toBe(2);
    });
  });

  it('아주 좁은 화면에서만 이름을 더 짧게 자른다', () => {
    expect(resolveHeroTextLayout(320).nameMaxLength).toBeLessThan(
      resolveHeroTextLayout(412).nameMaxLength
    );
  });

  it('넓은 화면끼리는 같은 이름 길이를 쓴다', () => {
    expect(resolveHeroTextLayout(412).nameMaxLength).toBe(resolveHeroTextLayout(900).nameMaxLength);
  });

  it('폭을 알 수 없으면 가장 좁은 화면 기준으로 안전하게 잡는다', () => {
    expect(resolveHeroTextLayout(0).nameMaxLength).toBe(resolveHeroTextLayout(320).nameMaxLength);
  });
});
