import { ActionDogAuthUser, buildAnonymousNickname } from './auth';

type SupabaseLikeUser = {
  id: string;
  is_anonymous?: boolean;
};

type SupabaseAuthLike = {
  getUser: () => Promise<{ data: { user: SupabaseLikeUser | null }; error: Error | null }>;
  signInAnonymously: () => Promise<{ data: { user: SupabaseLikeUser | null }; error: Error | null }>;
};

const isMissingSessionError = (error: Error): boolean =>
  error.name === 'AuthSessionMissingError' || /auth session missing/i.test(error.message);

const mapAnonymousUser = (user: SupabaseLikeUser): ActionDogAuthUser => ({
  id: user.id,
  name: buildAnonymousNickname(user.id),
  avatar: null,
  provider: 'anonymous',
});

export const ensureActionDogAnonymousUser = async (authClient: SupabaseAuthLike): Promise<ActionDogAuthUser> => {
  const current = await authClient.getUser();
  if (current.error && !isMissingSessionError(current.error)) {
    throw current.error;
  }

  if (current.data.user) {
    return mapAnonymousUser(current.data.user);
  }

  const created = await authClient.signInAnonymously();
  if (created.error) {
    throw created.error;
  }

  if (!created.data.user) {
    throw new Error('Supabase anonymous user was not created.');
  }

  return mapAnonymousUser(created.data.user);
};
