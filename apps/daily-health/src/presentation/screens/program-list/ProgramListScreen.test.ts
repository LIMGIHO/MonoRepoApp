import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const source = readFileSync('src/presentation/screens/program-list/ProgramListScreen.tsx', 'utf8');

describe('프로그램 목록', () => {
  it('AI 운동 도우미로 프로그램을 새로 만드는 바로가기 버튼을 표시하지 않는다', () => {
    expect(source).not.toContain('AI 운동 도우미로 프로그램 만들기');
  });
});
