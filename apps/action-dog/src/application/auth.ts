export type ActionDogAuthUser = {
  id: string;
  email?: string;
  name?: string;
  avatar?: string | null;
  provider: 'google' | 'anonymous';
};

export const buildAnonymousNickname = (userId: string): string => {
  const suffix = userId.replace(/-/g, '').slice(-4).toUpperCase();
  return `익명 플레이어 ${suffix || '0000'}`;
};
