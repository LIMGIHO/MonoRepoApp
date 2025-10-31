import type { GoogleAuthUserInfo } from '../../../domain/auth/types';

const DEFAULT_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/userinfo';

export async function fetchGoogleUserInfo(
  accessToken: string,
  endpoint: string = DEFAULT_ENDPOINT
): Promise<GoogleAuthUserInfo> {
  const response = await fetch(endpoint, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!response.ok) {
    throw new Error(`Failed to fetch Google user info: ${response.status}`);
  }

  return (await response.json()) as GoogleAuthUserInfo;
}
