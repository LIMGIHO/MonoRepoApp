import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/community/CommunityScreen.tsx', 'utf8');

describe('커뮤니티 프로그램 가져오기', () => {
  it('5/3/1 같은 프로토콜 프로그램의 설정도 함께 보존한다', () => {
    expect(source).toContain('protocol: post.program.protocol');
  });
});
