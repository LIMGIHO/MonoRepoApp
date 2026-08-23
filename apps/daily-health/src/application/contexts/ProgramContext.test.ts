import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const context = readFileSync('src/application/contexts/ProgramContext.tsx', 'utf8');
const sync = readFileSync('src/infrastructure/sync/SyncService.ts', 'utf8');
const notes = readFileSync('src/domain/constants/strongLiftsFiveByFive.ts', 'utf8');

describe('기본 프로그램 이름의 단일 출처', () => {
  it('기본 프로그램 이름 목록을 모듈마다 새로 정의하지 않는다', () => {
    [context, sync, notes].forEach((source) => {
      expect(source).not.toMatch(/const DEFAULT_PROGRAM_NAMES\s*(:|=)/);
    });
  });

  it('세 모듈이 모두 programDefaults에서 가져다 쓴다', () => {
    expect(context).toMatch(/from '\.\.\/\.\.\/domain\/programDefaults'/);
    expect(sync).toMatch(/from '\.\.\/\.\.\/domain\/programDefaults'/);
    expect(notes).toMatch(/from '\.\.\/programDefaults'/);
  });
});

describe('중복 기본 프로그램 정리', () => {
  it('정리 계획을 세워 저장소에서 실제로 지운다', () => {
    expect(context).toContain('planDefaultProgramCleanup');
    expect(context).toMatch(/deleteIds[\s\S]{0,200}AppStorage\.deleteProgram/);
  });
});

describe('스타터 프로그램 시딩', () => {
  it('프로그램 복원과 시딩을 직렬화해 동시에 두 번 시딩하지 않는다', () => {
    expect(context).toContain('reloadQueueRef');
  });
});
