export type StorageScopeUser = {
  id: string;
  provider: 'google' | 'guest';
};

export const resolveStorageUserScope = (user: StorageScopeUser | null): string =>
  user?.provider === 'google' ? user.id : 'local';

export type StorageLoadRequest = {
  isCurrent: () => boolean;
};

export class StorageLoadGuard {
  private scope: string | null = null;
  private revision = 0;

  setScope(scope: string | null): void {
    if (this.scope === scope) return;
    this.scope = scope;
    this.revision += 1;
  }

  begin(scope: string): StorageLoadRequest {
    const revision = ++this.revision;
    return {
      isCurrent: () => this.scope === scope && this.revision === revision,
    };
  }

  invalidate(): void {
    this.revision += 1;
  }
}
