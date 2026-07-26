import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { update } from '@packages/lib';

import { ActionDogGameScreen } from './src/presentation/screens/ActionDogGameScreen';
import { ActionDogStartScreen } from './src/presentation/screens/ActionDogStartScreen';
import { useActionDogAuth } from './src/presentation/hooks/useActionDogAuth';
import { uploadRankingToSupabase } from './src/infrastructure/ranking/supabaseRankingApi';
import { actionDogAudioManager } from './src/infrastructure/audio/ActionDogAudioManager';
import { useActionDogRewarded } from './src/infrastructure/ads/useActionDogRewarded';
import { parseChallengeUrl } from './src/application/challengeLink';
import {
  ACTION_DOG_CHALLENGE_SCORE_KEY,
  ACTION_DOG_GAMES_UNTIL_REWARDED_KEY,
} from './src/application/storageKeys';

void actionDogAudioManager.prime().catch(() => undefined);

const DEFAULT_GAMES_UNTIL_REWARDED = 3;
const waitForUnmount = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const VersionBadge: React.FC<{ currentVersion: string }> = ({ currentVersion }) => (
  <View pointerEvents="none" style={styles.versionBadge}>
    <Text style={styles.versionText}>v{currentVersion}</Text>
  </View>
);

export default function App() {
  const [started, setStarted] = React.useState(false);
  const [gameSessionKey, setGameSessionKey] = React.useState(0);
  const [starting, setStarting] = React.useState(false);
  const [audioReady, setAudioReady] = React.useState(false);
  const [rewardedCounterReady, setRewardedCounterReady] = React.useState(false);
  const [challengeScore, setChallengeScore] = React.useState<number | null>(null);
  const { user, authLoading, errorMessage, login, logout } = useActionDogAuth();
  const audioWarmupRef = React.useRef<Promise<void> | null>(null);
  const startingRef = React.useRef(false);
  // 복원된(구) 도전 점수가 방금 도착한 새 링크를 덮어쓰지 않도록 하는 가드.
  // applyChallengeLink는 유효한 링크를 파싱하는 즉시(await 이전에) 이 값을 true로 설정하므로,
  // 복원 프로미스가 나중에 풀리더라도 그 시점에 이 값을 확인하면 새 링크 도착 여부를 정확히 알 수 있다.
  const challengeLinkAppliedRef = React.useRef(false);
  const rewardedAd = useActionDogRewarded();
  const gamesUntilRewardedRef = React.useRef(DEFAULT_GAMES_UNTIL_REWARDED);
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const defaultUpdatePolicyUrl = 'https://limgiho.github.io/privacy-pages/action-dog/version.json';
  const policyUrlFromExtra = typeof extra.updatePolicyUrl === 'string' ? extra.updatePolicyUrl.trim() : '';
  const policyUrl = policyUrlFromExtra.length > 0 ? policyUrlFromExtra : defaultUpdatePolicyUrl;
  const currentVersion =
    Application.nativeApplicationVersion ?? Constants.expoConfig?.version ?? Constants.manifest2?.extra?.expoClient?.version ?? '0.0.0';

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

  const applyChallengeLink = React.useCallback((url: string | null | undefined) => {
    const parsed = parseChallengeUrl(url);
    if (!parsed) {
      return;
    }

    challengeLinkAppliedRef.current = true;
    setChallengeScore(parsed.score);
    AsyncStorage.setItem(ACTION_DOG_CHALLENGE_SCORE_KEY, String(parsed.score)).catch((error) => {
      if (__DEV__) {
        console.warn('[App] challenge score save failed', error);
      }
    });
  }, []);

  React.useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(ACTION_DOG_CHALLENGE_SCORE_KEY)
      .then((stored) => {
        if (!mounted || challengeLinkAppliedRef.current || stored == null) {
          return;
        }

        const parsed = Number(stored);
        if (Number.isFinite(parsed) && parsed >= 0) {
          setChallengeScore(parsed);
        }
      })
      .catch((error) => {
        if (__DEV__) {
          console.warn('[App] challenge score restore failed', error);
        }
      });

    Linking.getInitialURL()
      .then((url) => {
        if (!mounted) {
          return;
        }
        applyChallengeLink(url);
      })
      .catch((error) => {
        if (__DEV__) {
          console.warn('[App] initial challenge link read failed', error);
        }
      });

    const subscription = Linking.addEventListener('url', (event) => {
      applyChallengeLink(event.url);
    });

    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [applyChallengeLink]);

  const clearChallenge = React.useCallback(() => {
    setChallengeScore(null);
    AsyncStorage.removeItem(ACTION_DOG_CHALLENGE_SCORE_KEY).catch((error) => {
      if (__DEV__) {
        console.warn('[App] challenge score clear failed', error);
      }
    });
  }, []);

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
          challengeScore={challengeScore}
          onExitChallenge={clearChallenge}
        />
      )}
      <VersionBadge currentVersion={currentVersion} />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  versionBadge: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(8, 12, 22, 0.66)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  versionText: {
    color: '#dfe8ff',
    fontSize: 11,
    fontWeight: '600',
  },
});
