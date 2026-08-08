import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/components/FiveThreeOneProgramGuide.tsx', 'utf8');

describe('5/3/1 운동 원칙 안내', () => {
  it('언제든 열 수 있는 원칙 안내 팝업과 실패 대응을 제공한다', () => {
    expect(source).toContain('운동 원칙 보기');
    expect(source).toContain('최소 반복에 실패했을 때');
    expect(source).toContain('같은 주차·같은 리프트 재시도');
  });
});
