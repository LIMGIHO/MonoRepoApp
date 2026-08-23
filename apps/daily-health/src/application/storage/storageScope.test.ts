import { describe, expect, it } from 'vitest';

import { StorageLoadGuard, resolveStorageUserScope } from './storageScope';

describe('resolveStorageUserScope', () => {
  it('Google 사용자만 계정 ID 범위를 사용한다', () => {
    expect(resolveStorageUserScope({ id: 'google-user', provider: 'google' })).toBe('google-user');
    expect(resolveStorageUserScope({ id: 'guest-user', provider: 'guest' })).toBe('local');
    expect(resolveStorageUserScope(null)).toBe('local');
  });
});

describe('StorageLoadGuard', () => {
  it('사용자 범위가 바뀌면 이전 요청을 무효화한다', () => {
    const guard = new StorageLoadGuard();
    guard.setScope('local');
    const localRequest = guard.begin('local');

    guard.setScope('google-user');

    expect(localRequest.isCurrent()).toBe(false);
    expect(guard.begin('google-user').isCurrent()).toBe(true);
  });

  it('같은 범위의 새 요청이 이전 요청을 대체한다', () => {
    const guard = new StorageLoadGuard();
    guard.setScope('google-user');
    const first = guard.begin('google-user');
    const second = guard.begin('google-user');

    expect(first.isCurrent()).toBe(false);
    expect(second.isCurrent()).toBe(true);
  });

  it('명시적으로 무효화한 요청은 더 이상 현재 요청이 아니다', () => {
    const guard = new StorageLoadGuard();
    guard.setScope('google-user');
    const request = guard.begin('google-user');

    guard.invalidate();

    expect(request.isCurrent()).toBe(false);
  });
});
