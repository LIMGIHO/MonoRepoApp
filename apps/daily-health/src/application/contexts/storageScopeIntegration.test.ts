import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const programContext = readFileSync('src/application/contexts/ProgramContext.tsx', 'utf8');
const workoutContext = readFileSync('src/application/contexts/WorkoutLogContext.tsx', 'utf8');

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

describe('운동 기록 저장 범위', () => {
  it('프로그램과 동일한 공용 사용자 범위를 사용한다', () => {
    expect(workoutContext).toContain('resolveStorageUserScope(user)');
    expect(workoutContext).not.toContain("user?.id ?? 'local'");
  });

  it('인증 초기화 중에는 기록을 복원하지 않고 오래된 결과를 폐기한다', () => {
    expect(workoutContext).toContain('const { user, initializing } = useAuthContext()');
    expect(workoutContext).toContain('const activeStorageScope = initializing ? null : storageUserId');
    expect(workoutContext).toContain('new StorageLoadGuard()');
    expect(workoutContext).toContain('request.isCurrent()');
  });
});
