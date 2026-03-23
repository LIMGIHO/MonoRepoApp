export type GoogleAuthClientIds = {
  expoClientId?: string;
  iosClientId?: string;
  androidClientId?: string;
  webClientId?: string;
};

export type GoogleAuthConfigInput =
  Partial<Record<keyof GoogleAuthClientIds, string | null | undefined>> | null | undefined;

export type GoogleAuthConfig = GoogleAuthClientIds;

export type GoogleAuthUserInfo = {
  sub: string;
  email: string;
  name: string;
  picture?: string | null;
};

export type GoogleAuthUser = {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
};

export type GoogleAuthTokens = {
  accessToken: string;
  idToken?: string | null;
  refreshToken?: string | null;
  accessTokenExpiresAt?: number | null;
};

export type GoogleAuthResult = {
  user: GoogleAuthUser;
  tokens: GoogleAuthTokens;
};

export type GoogleAuthAnalytics = {
  track: (event: string, payload?: Record<string, unknown>) => void;
} | null;

export type GoogleAuthErrorCode =
  | 'not_configured'
  | 'request_unavailable'
  | 'refresh_failed'
  | 'prompt_failed'
  | 'user_info_failed'
  | 'unknown';

export type GoogleAuthError = {
  code: GoogleAuthErrorCode;
  message: string;
  cause?: unknown;
};

export type UseGoogleOAuthOptions = {
  config: GoogleAuthConfigInput;
  rememberedEmail?: string | null;
  storedRefreshToken?: string | null;
  forcePromptSelectAccount?: boolean;
  analytics?: GoogleAuthAnalytics;
  scopes?: string[];
  userInfoEndpoint?: string;
  projectFullNameForProxy?: string | null;
  customRedirectUri?: string | null;
};

export type UseGoogleOAuthResult = {
  loading: boolean;
  error: GoogleAuthError | null;
  isConfigured: boolean;
  requestReady: boolean;
  signIn: () => Promise<GoogleAuthResult | null>;
  signInSilently: () => Promise<GoogleAuthResult | null>;
  resetError: () => void;
};
