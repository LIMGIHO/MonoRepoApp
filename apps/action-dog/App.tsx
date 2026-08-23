import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { SafeAreaProvider } from 'react-native-safe-area-context';
// 루트 배럴(@packages/lib)은 ads까지 함께 re-export하므로, 웹 번들에서
// 네이티브 전용인 react-native-google-mobile-ads가 딸려 들어온다.
// 필요한 서브패스만 직접 import해서 그 경로를 끊는다.
import * as update from '@packages/lib/update';
import { BuildSeal } from '@packages/ui/native';

import { ActionDogGameScreen } from './src/presentation/screens/ActionDogGameScreen';
import { ActionDogStartScreen } from './src/presentation/screens/ActionDogStartScreen';
import { useActionDogAuth } from './src/presentation/hooks/useActionDogAuth';
import { uploadRankingToSupabase } from './src/infrastructure/ranking/supabaseRankingApi';
import { actionDogAudioManager } from './src/infrastructure/audio/ActionDogAudioManager';
import { useActionDogRewarded } from './src/infrastructure/ads/useActionDogRewarded';
import { useChallengeLink } from './src/presentation/hooks/useChallengeLink';
import { ACTION_DOG_GAMES_UNTIL_REWARDED_KEY } from './src/application/storageKeys';

void actionDogAudioManager.prime().catch(() => undefined);

const DEFAULT_GAMES_UNTIL_REWARDED = 3;
const waitForUnmount = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

export default function App() {
  const [started, setStarted] = React.useState(false);
  const [gameSessionKey, setGameSessionKey] = React.useState(0);
  const [starting, setStarting] = React.useState(false);
  const [audioReady, setAudioReady] = React.useState(false);
  const [rewardedCounterReady, setRewardedCounterReady] = React.useState(false);
  const { user, authLoading, errorMessage, isConfigured, login, logout } = useActionDogAuth();
  const { challengeScore, clearChallenge } = useChallengeLink();
  const audioWarmupRef = React.useRef<Promise<void> | null>(null);
  const startingRef = React.useRef(false);
  const rewardedAd = useActionDogRewarded();
  const gamesUntilRewardedRef = React.useRef(DEFAULT_GAMES_UNTIL_REWARDED);
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const defaultUpdatePolicyUrl = 'https://limgiho.github.io/privacy-pages/action-dog/version.json';
  const policyUrlFromExtra = typeof extra.updatePolicyUrl === 'string' ? extra.updatePolicyUrl.trim() : '';
  const policyUrl = policyUrlFromExtra.length > 0 ? policyUrlFromExtra : defaultUpdatePolicyUrl;
  const currentVersion =
    Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? Constants.manifest2?.extra?.expoClient?.version ?? '0.0.0';
  const buildAuthor = typeof extra.buildAuthor === 'string' ? extra.buildAuthor : 'Giho';
  const buildDate = typeof extra.buildDate === 'string' ? extra.buildDate : undefined;

  update.useUpdatePrompt({
    currentVersion,
    policyUrl,
    fallbackPolicy: {
      storeUrl: 'https://play.google.com/store/apps/details?id=com.giholim.actiondog',
      title: '업데이트 안내',
      optionalMessage: '새 버전이 있습니다. 업데이트 후 더 안정적으로 사용할 수 있어요.',
      forceMessage: '계속 사용하려면 최신 버전으로 업데이트해 주세요.',
    },
    requiredOpenStrategy: 'immediate',
    onError: (error) => {
      if (__DEV__) {
        console.warn('[ActionDog][UpdatePrompt] check failed', error);
      }
    },
  });

  React.useEffect(() => {
    actionDogAudioManager.prime().catch(() => undefined);
    const warmupPromise = actionDogAudioManager.warmup();
    audioWarmupRef.current = warmupPromise;
    warmupPromise
      .then(() => {
        setAudioReady(true);
      })
      .catch((error) => {
        if (__DEV__) {
          console.warn('[App] audio warmup failed', error);
        }
        setAudioReady(false);
      });
  }, []);

  React.useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(ACTION_DOG_GAMES_UNTIL_REWARDED_KEY)
      .then((stored) => {
        if (!mounted) {
          return;
        }

        const parsed = Number(stored ?? String(DEFAULT_GAMES_UNTIL_REWARDED));
        gamesUntilRewardedRef.current =
          Number.isFinite(parsed) && parsed >= 0 ? Math.floor(parsed) : DEFAULT_GAMES_UNTIL_REWARDED;
        if (gamesUntilRewardedRef.current <= 1) {
          void rewardedAd.preload();
        }
        setRewardedCounterReady(true);
      })
      .catch((error) => {
        if (__DEV__) {
          console.warn('[App] rewarded counter load failed', error);
        }
        if (!mounted) {
          return;
        }
        gamesUntilRewardedRef.current = DEFAULT_GAMES_UNTIL_REWARDED;
        setRewardedCounterReady(true);
      });

    return () => {
      mounted = false;
    };
  }, [rewardedAd]);

  const persistRewardedCounter = React.useCallback(async (value: number) => {
    gamesUntilRewardedRef.current = value;
    try {
      await AsyncStorage.setItem(ACTION_DOG_GAMES_UNTIL_REWARDED_KEY, String(value));
    } catch (error) {
      if (__DEV__) {
        console.warn('[App] rewarded counter save failed', error);
      }
    }
  }, []);

  const handleSubmitScore = React.useCallback(
    async (score: number) => {
      if (user) {
        await uploadRankingToSupabase(user, score);
      }
    },
    [user],
  );

  const handleGameCompleted = React.useCallback(async () => {
    const nextValue = Math.max(0, gamesUntilRewardedRef.current - 1);
    await persistRewardedCounter(nextValue);
    if (nextValue <= 1) {
      void rewardedAd.preload();
    }

    if (nextValue > 0) {
      return;
    }

    const result = await rewardedAd.showIfEligible();
    if (result.shown) {
      await persistRewardedCounter(DEFAULT_GAMES_UNTIL_REWARDED);
      return;
    }

    if (__DEV__) {
      console.warn('[App] rewarded not shown after game over', result.reason);
    }
    void rewardedAd.preload();
  }, [persistRewardedCounter, rewardedAd]);

  const startRun = React.useCallback(async () => {
    if (startingRef.current) {
      return;
    }

    startingRef.current = true;
    setStarting(true);
    try {
      if (!rewardedCounterReady) {
        return;
      }

      if (started) {
        setStarted(false);
        await waitForUnmount();
      }

      const warmupPromise = audioWarmupRef.current ?? actionDogAudioManager.warmup();
      audioWarmupRef.current = warmupPromise;
      await warmupPromise;
      setAudioReady(true);

      if (gamesUntilRewardedRef.current <= 0) {
        const result = await rewardedAd.showIfEligible();
        if (result.shown) {
          await persistRewardedCounter(DEFAULT_GAMES_UNTIL_REWARDED);
        } else if (__DEV__) {
          console.warn('[App] rewarded not shown before start', result.reason);
        }
      }

      if (gamesUntilRewardedRef.current <= 1) {
        void rewardedAd.preload();
      }

      setStarted(true);
      setGameSessionKey((prev) => prev + 1);
    } catch (error) {
      if (__DEV__) {
        console.warn('[App] start blocked until audio ready', error);
      }
    } finally {
      startingRef.current = false;
      setStarting(false);
    }
  }, [persistRewardedCounter, rewardedAd, rewardedCounterReady, started]);

  const handleStart = React.useCallback(async () => {
    await startRun();
  }, [startRun]);

  const handleRestartRun = React.useCallback(async () => {
    await startRun();
  }, [startRun]);

  return (
    <SafeAreaProvider>
      {started ? (
        <ActionDogGameScreen
          key={gameSessionKey}
          onGoHome={() => setStarted(false)}
          onRestartRun={handleRestartRun}
          restartLoading={starting}
          onSubmitScore={handleSubmitScore}
          onGameCompleted={handleGameCompleted}
          challengeScore={challengeScore}
        />
      ) : (
        <ActionDogStartScreen
          onStart={handleStart}
          startLoading={starting || !audioReady || !rewardedCounterReady}
          user={user}
          authLoading={authLoading}
          authErrorMessage={errorMessage}
          onLogin={login}
          onLogout={logout}
          loginAvailable={isConfigured}
          challengeScore={challengeScore}
          onExitChallenge={clearChallenge}
        />
      )}
      {/* 기존 자체 배지를 comment-filter / daily-health와 같은 공용 BuildSeal로 교체.
          두 앱은 position="left"지만 여기는 원래 배지 자리를 유지해 오른쪽에 둔다. */}
      <BuildSeal
        version={currentVersion}
        author={buildAuthor}
        buildDate={buildDate}
        position="right"
        bottom={12}
      />
    </SafeAreaProvider>
  );
}
