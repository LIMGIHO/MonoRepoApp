import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const programContext = readFileSync('src/application/contexts/ProgramContext.tsx', 'utf8');

describe('프로그램 저장 범위', () => {
  it('인증 초기화 중에는 프로그램 복원과 스타터 시딩을 시작하지 않는다', () => {
    expect(programContext).toContain('const { user, initializing } = useAuthContext()');
    expect(programContext).toContain('const activeStorageScope = initializing ? null : storageUserId');
    expect(programContext).toMatch(/if \(!activeStorageScope\) \{\s*return Promise\.resolve\(\);\s*\}/);
  });

  it('프로그램 복원 결과를 반영하기 전에 현재 요청인지 확인한다', () => {
    expect(programContext).toContain("from '../storage/storageScope'");
    expect(programContext).toContain('new StorageLoadGuard()');
    expect(programContext).toContain('request.isCurrent()');
    expect(programContext).toContain('reloadQueueRef');
  });
});
