import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/community/components/CommunityFeed.tsx', 'utf8');

describe('공식 커뮤니티 프로그램 표시', () => {
  it('기본 프로그램이라는 명시적 표시가 없는 StrongLifts 게시물은 숨기지 않는다', () => {
    expect(source).not.toContain("['5x5 베이식 프로그램', 'StrongLifts 5x5']");
    expect(source).toContain('!(p.program?.isDefault ?? false)');
  });
});
