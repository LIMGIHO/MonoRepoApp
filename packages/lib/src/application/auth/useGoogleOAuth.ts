import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as AuthSession from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import Constants from 'expo-constants';

import type {
  GoogleAuthConfig,
  GoogleAuthConfigInput,
  GoogleAuthError,
  GoogleAuthErrorCode,
  GoogleAuthResult,
  GoogleAuthTokens,
  GoogleAuthUser,
  UseGoogleOAuthOptions,
  UseGoogleOAuthResult,
} from '../../domain/auth/types';
import { fetchGoogleUserInfo } from '../../infrastructure/auth';

WebBrowser.maybeCompleteAuthSession();

const DEFAULT_SCOPES = ['openid', 'profile', 'email'] as const;

const DEFAULT_ERROR_MESSAGES: Record<GoogleAuthErrorCode, string> = {
  not_configured: 'Google OAuth client IDs are not configured.',
  request_unavailable: 'Google OAuth request is not ready yet.',
  refresh_failed: 'Failed to refresh Google credentials.',
  prompt_failed: 'Google sign-in flow was not completed.',
  user_info_failed: 'Unable to load Google user profile.',
  unknown: 'Unexpected Google OAuth error.',
};

const sanitizeClientId = (value?: string | null): string | undefined => {
  if (!value) {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
};

const sanitizeConfig = (config: GoogleAuthConfigInput): GoogleAuthConfig => ({
  expoClientId: sanitizeClientId(config?.expoClientId),
  iosClientId: sanitizeClientId(config?.iosClientId),
  androidClientId: sanitizeClientId(config?.androidClientId),
  webClientId: sanitizeClientId(config?.webClientId),
});

const computeExpiresAt = (issuedAt?: number | null, expiresIn?: number | null): number | null => {
  if (!expiresIn) {
    return null;
  }
  const baseMs = (issuedAt ?? Math.floor(Date.now() / 1000)) * 1000;
  return baseMs + expiresIn * 1000;
};

const createError = (code: GoogleAuthErrorCode, cause?: unknown): GoogleAuthError => ({
  code,
  message: DEFAULT_ERROR_MESSAGES[code],
  cause,
});

const buildUser = (payload: { sub: string; email: string; name: string; picture?: string | null }): GoogleAuthUser => ({
  id: payload.sub,
  email: payload.email,
  name: payload.name,
  avatar: payload.picture ?? null,
});

const debugWarn = (...args: unknown[]) => {
  if (__DEV__) {
    console.warn(...args);
  }
};

const debugError = (...args: unknown[]) => {
  if (__DEV__) {
    console.error(...args);
  }
};

const extractAuthUrlDebugInfo = (authUrl?: string | null) => {
  if (!authUrl) {
    return null;
  }

  try {
    const parsed = new URL(authUrl);
    return {
      clientId: parsed.searchParams.get('client_id'),
      redirectUri: parsed.searchParams.get('redirect_uri'),
      responseType: parsed.searchParams.get('response_type'),
      scope: parsed.searchParams.get('scope'),
      prompt: parsed.searchParams.get('prompt'),
      codeChallengeMethod: parsed.searchParams.get('code_challenge_method'),
    };
  } catch {
    return null;
  }
};

const buildNativeRedirectUri = (clientId?: string): string | undefined => {
  if (!clientId) {
    return undefined;
  }
  const normalized = clientId.replace(/\.apps\.googleusercontent\.com$/, '');
  return `com.googleusercontent.apps.${normalized}:/oauthredirect`;
};

const buildTokens = (
  response: Pick<AuthSession.TokenResponse, 'accessToken' | 'refreshToken' | 'issuedAt' | 'expiresIn'> & { idToken?: string | null },
  fallbackRefreshToken?: string | null
): GoogleAuthTokens => ({
  accessToken: response.accessToken,
  idToken: response.idToken ?? null,
  refreshToken: response.refreshToken ?? fallbackRefreshToken ?? null,
  accessTokenExpiresAt: computeExpiresAt(response.issuedAt, response.expiresIn),
});

export function useGoogleOAuth(options: UseGoogleOAuthOptions): UseGoogleOAuthResult {
  const {
    config,
    rememberedEmail,
    storedRefreshToken,
    forcePromptSelectAccount = false,
    analytics = null,
    scopes: inputScopes,
    userInfoEndpoint,
    projectFullNameForProxy: projectFullNameForProxyInput = null,
    customRedirectUri = null,
  } = options;

  const scopes = useMemo(
    () => (inputScopes && inputScopes.length > 0 ? inputScopes : [...DEFAULT_SCOPES]),
    [inputScopes]
  );

  const sanitizedConfig = useMemo(() => sanitizeConfig(config), [config]);

  const isExpoGo = Constants.appOwnership === 'expo';

  const expoClientIdForProxy = useMemo(
    () => sanitizedConfig.expoClientId ?? sanitizedConfig.webClientId ?? undefined,
    [sanitizedConfig.expoClientId, sanitizedConfig.webClientId]
  );

  const isConfigured = useMemo(() => {
    if (isExpoGo) {
      return Boolean(expoClientIdForProxy);
    }

    return Boolean(
      sanitizedConfig.expoClientId ||
      sanitizedConfig.iosClientId ||
      sanitizedConfig.androidClientId ||
      sanitizedConfig.webClientId
    );
  }, [
    expoClientIdForProxy,
    isExpoGo,
    sanitizedConfig.androidClientId,
    sanitizedConfig.expoClientId,
    sanitizedConfig.iosClientId,
    sanitizedConfig.webClientId,
  ]);

  const derivedProjectFullName = useMemo(() => {
    const owner = Constants?.expoConfig?.owner;
    const slug = Constants?.expoConfig?.slug;
    if (owner && slug) {
      return `@${owner}/${slug}`;
    }
    return null;
  }, []);

  const nativeRedirectUri = useMemo(() => {
    if (Platform.OS === 'ios') {
      return buildNativeRedirectUri(sanitizedConfig.iosClientId);
    }
    if (Platform.OS === 'android') {
      return buildNativeRedirectUri(sanitizedConfig.androidClientId);
    }
    return undefined;
  }, [sanitizedConfig.androidClientId, sanitizedConfig.iosClientId]);

  const projectNameForProxy = projectFullNameForProxyInput ?? derivedProjectFullName ?? undefined;

  const redirectUri = useMemo(() => {
    if (customRedirectUri) {
      return customRedirectUri;
    }

    if (isExpoGo) {
      const expoConfig = Constants?.expoConfig;
      const scheme = expoConfig?.scheme;

      return AuthSession.makeRedirectUri({
        path: 'oauthredirect',
        scheme: typeof scheme === 'string' ? scheme : undefined,
        // Cast needed because type defs don't yet include these fields
        ...(projectNameForProxy ? { projectNameForProxy } : {}),
        useProxy: true,
      } as AuthSession.AuthSessionRedirectUriOptions & { useProxy: boolean; projectNameForProxy?: string });
    }

    return nativeRedirectUri;
  }, [customRedirectUri, isExpoGo, nativeRedirectUri, projectNameForProxy]);

  const loginHint = useMemo(() => {
    if (!rememberedEmail) {
      return undefined;
    }
    const trimmed = rememberedEmail.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  }, [rememberedEmail]);

  const hasStoredRefreshToken = Boolean(storedRefreshToken);

  const googleRequestConfig = useMemo<Google.GoogleAuthRequestConfig>(
    () => {
      const baseConfig: Partial<Google.GoogleAuthRequestConfig> = {
        iosClientId: sanitizedConfig.iosClientId,
        androidClientId: sanitizedConfig.androidClientId,
        webClientId: sanitizedConfig.webClientId,
        scopes,
        extraParams: {
          access_type: 'offline',
          ...(forcePromptSelectAccount ? { prompt: 'select_account' } : {}),
        },
      };

      if (redirectUri) {
        baseConfig.redirectUri = redirectUri;
      }

      if (!forcePromptSelectAccount) {
        baseConfig.loginHint = loginHint;
      }

      if (isExpoGo && expoClientIdForProxy) {
        baseConfig.clientId = expoClientIdForProxy;
      }

      return baseConfig as Google.GoogleAuthRequestConfig;
    },
    [
      expoClientIdForProxy,
      forcePromptSelectAccount,
      hasStoredRefreshToken,
      isExpoGo,
      loginHint,
      sanitizedConfig.androidClientId,
      sanitizedConfig.expoClientId,
      sanitizedConfig.iosClientId,
      sanitizedConfig.webClientId,
      scopes,
      redirectUri,
    ]
  );

  const [request, _response, promptAsync] = Google.useAuthRequest(googleRequestConfig);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<GoogleAuthError | null>(null);

  // Debug: Log request details when it changes
  // Removed noisy request-ready logging; we log the actual auth URL only when signIn starts.

  const resolveUserInfo = useCallback(
    (accessToken: string) => fetchGoogleUserInfo(accessToken, userInfoEndpoint),
    [userInfoEndpoint]
  );

  const buildResult = useCallback(
    async (
      response: Pick<AuthSession.TokenResponse, 'accessToken' | 'refreshToken' | 'issuedAt' | 'expiresIn'> & { idToken?: string | null },
      refreshTokenFallback?: string | null
    ): Promise<GoogleAuthResult> => {
      const userInfo = await resolveUserInfo(response.accessToken);
      return {
        user: buildUser(userInfo),
        tokens: buildTokens(response, refreshTokenFallback),
      };
    },
    [resolveUserInfo]
  );

  const signInSilently = useCallback(async (): Promise<GoogleAuthResult | null> => {
    if (!storedRefreshToken) {
      return null;
    }

    const clientIdForRefresh =
      Platform.OS === 'android'
        ? sanitizedConfig.androidClientId
        : Platform.OS === 'ios'
          ? sanitizedConfig.iosClientId
          : sanitizedConfig.webClientId ?? sanitizedConfig.expoClientId;

    if (!clientIdForRefresh) {
      return null;
    }

    try {
      const tokenResult = await AuthSession.refreshAsync(
        {
          clientId: clientIdForRefresh,
          refreshToken: storedRefreshToken,
          scopes,
        },
        Google.discovery
      );

      if (!tokenResult?.accessToken) {
        return null;
      }

      const result = await buildResult(tokenResult, storedRefreshToken);

      analytics?.track('auth_login', {
        provider: 'google',
        userId: result.user.id,
        method: 'refresh',
      });

      return result;
    } catch (refreshError) {
      analytics?.track('auth_login_error', {
        provider: 'google',
        message: 'refresh_failed',
      });
      return null;
    }
  }, [
    analytics,
    buildResult,
    sanitizedConfig.androidClientId,
    sanitizedConfig.expoClientId,
    sanitizedConfig.iosClientId,
    sanitizedConfig.webClientId,
    scopes,
    storedRefreshToken,
  ]);

  const signIn = useCallback(async (): Promise<GoogleAuthResult | null> => {
    setError(null);

    if (!isConfigured) {
      const err = createError('not_configured');
      setError(err);
      return null;
    }

    if (!request) {
      const err = createError('request_unavailable');
      setError(err);
      return null;
    }

    setLoading(true);

    try {
      if (!forcePromptSelectAccount) {
        const silentResult = await signInSilently();
        if (silentResult) {
          setLoading(false);
          return silentResult;
        }
      }

      // Build the auth URL first to force PKCE code/challenge generation and log actual request params.
      const authUrl = request.makeAuthUrlAsync ? await request.makeAuthUrlAsync(Google.discovery) : request.url;
      debugWarn('[useGoogleOAuth] auth url prepared', {
        hasCodeVerifier: !!request.codeVerifier,
        hasCodeChallenge: !!request.codeChallenge,
        responseType: request.responseType,
        usePKCE: request.usePKCE,
        hasRedirectUri: Boolean(request.redirectUri),
        hasUrl: Boolean(authUrl),
        details: extractAuthUrlDebugInfo(authUrl),
      });

      let interaction = await promptAsync({ url: authUrl ?? undefined });
      let retriedExchange = false;

      if (!interaction || interaction.type === 'dismiss' || interaction.type === 'cancel' || interaction.type === 'opened' || interaction.type === 'locked') {
        setLoading(false);
        return null;
      }

      if (interaction.type === 'error') {
        const err = createError('prompt_failed');
        setError(err);
        analytics?.track('auth_login_error', {
          provider: 'google',
          message: 'response_error',
        });
        setLoading(false);
        return null;
      }

      if (interaction.type !== 'success') {
        setLoading(false);
        return null;
      }

      {
        let auth = interaction.authentication;
        let refreshTokenFallback = auth?.refreshToken ?? storedRefreshToken ?? null;

        debugWarn('[useGoogleOAuth] interaction', {
          type: interaction.type,
          hasAuth: !!auth,
          hasAccessToken: !!auth?.accessToken,
          hasCode: !!interaction.params?.code,
        });

        if ((!auth || !auth.accessToken) && interaction.params?.code) {
          const codeVerifier = request?.codeVerifier;
          const redirectUri = request?.redirectUri;
          const clientIdForExchange =
            Platform.OS === 'android'
              ? sanitizedConfig.androidClientId
              : Platform.OS === 'ios'
                ? sanitizedConfig.iosClientId
                : sanitizedConfig.webClientId ?? sanitizedConfig.expoClientId;

          if (!clientIdForExchange || !codeVerifier || !redirectUri) {
            debugError('[useGoogleOAuth] code exchange unavailable', {
              hasClientId: !!clientIdForExchange,
              hasCodeVerifier: !!codeVerifier,
              hasRedirectUri: !!redirectUri,
            });
            const err = createError('prompt_failed', { reason: 'code_exchange_unavailable' });
            setError(err);
            setLoading(false);
            return null;
          }

          let currentCode = interaction.params.code;
          while ((!auth || !auth.accessToken) && currentCode) {
            debugWarn('[useGoogleOAuth] code exchange attempt', {
              hasClientId: true,
              hasCodeVerifier: true,
              hasRedirectUri: true,
              platform: Platform.OS,
            });

            try {
              debugWarn('[useGoogleOAuth] exchanging code...');
              const exchanged = await AuthSession.exchangeCodeAsync(
                {
                  clientId: clientIdForExchange,
                  code: currentCode,
                  redirectUri,
                  extraParams: { code_verifier: codeVerifier },
                },
                Google.discovery
              );
              debugWarn('[useGoogleOAuth] code exchange success', {
                hasAccessToken: !!exchanged.accessToken,
                hasRefreshToken: !!exchanged.refreshToken,
              });
              auth = exchanged;
              refreshTokenFallback = exchanged.refreshToken ?? refreshTokenFallback;
              break;
            } catch (exchangeError) {
              const message = exchangeError instanceof Error ? exchangeError.message : String(exchangeError);
              const isInvalidGrant = typeof message === 'string' && message.toLowerCase().includes('invalid');
              const willRetry = isInvalidGrant && !retriedExchange;

              debugError('[useGoogleOAuth] code exchange failed', {
                message,
                hasClientId: Boolean(clientIdForExchange),
                hasRedirectUri: Boolean(redirectUri),
                hasCodeVerifier: true,
                willRetry,
              });

              if (!willRetry) {
                const err = createError('prompt_failed', exchangeError);
                setError(err);
                analytics?.track('auth_login_error', {
                  provider: 'google',
                  message: 'code_exchange_failed',
                });
                setLoading(false);
                return null;
              }

              retriedExchange = true;
              interaction = await promptAsync({ url: authUrl ?? undefined });
              if (!interaction || interaction.type !== 'success') {
                setLoading(false);
                return null;
              }
              auth = interaction.authentication;
              refreshTokenFallback = auth?.refreshToken ?? storedRefreshToken ?? null;
              currentCode = interaction.params?.code;
            }
          }
        }

        if (!auth || !auth.accessToken) {
          const err = createError('prompt_failed');
          setError(err);
          setLoading(false);
          return null;
        }

        const result = await buildResult(auth, refreshTokenFallback);

        analytics?.track('auth_login', {
          provider: 'google',
          userId: result.user.id,
          method: 'prompt',
        });

        setLoading(false);
        return result;
      }
    } catch (promptError) {
      const err = createError('unknown', promptError);
      setError(err);
      analytics?.track('auth_login_error', {
        provider: 'google',
        message: promptError instanceof Error ? promptError.message : 'unknown',
      });
      setLoading(false);
      throw promptError;
    }
  }, [analytics, buildResult, forcePromptSelectAccount, isConfigured, promptAsync, request, signInSilently, storedRefreshToken]);

  const resetError = useCallback(() => setError(null), []);

  return {
    loading,
    error,
    isConfigured,
    requestReady: Boolean(request),
    signIn,
    signInSilently,
    resetError,
  };
}
