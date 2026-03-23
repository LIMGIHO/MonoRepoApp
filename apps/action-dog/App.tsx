import AsyncStorage from '@react-native-async-storage/async-storage';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ActionDogGameScreen } from './src/presentation/screens/ActionDogGameScreen';
import { ActionDogStartScreen } from './src/presentation/screens/ActionDogStartScreen';
import { useActionDogAuth } from './src/presentation/hooks/useActionDogAuth';
import { uploadRankingToSupabase } from './src/infrastructure/ranking/supabaseRankingApi';
import { actionDogAudioManager } from './src/infrastructure/audio/ActionDogAudioManager';
import { useActionDogRewarded } from './src/infrastructure/ads/useActionDogRewarded';
import { ACTION_DOG_GAMES_UNTIL_REWARDED_KEY } from './src/application/storageKeys';

void actionDogAudioManager.prime().catch(() => undefined);

const DEFAULT_GAMES_UNTIL_REWARDED = 2;

export default function App() {
  const [started, setStarted] = React.useState(false);
  const [starting, setStarting] = React.useState(false);
  const [audioReady, setAudioReady] = React.useState(false);
  const [rewardedCounterReady, setRewardedCounterReady] = React.useState(false);
  const { user, authLoading, errorMessage, login, logout } = useActionDogAuth();
  const audioWarmupRef = React.useRef<Promise<void> | null>(null);
  const rewardedAd = useActionDogRewarded();
  const gamesUntilRewardedRef = React.useRef(DEFAULT_GAMES_UNTIL_REWARDED);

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
  }, []);

  const handleSubmitScore = React.useCallback(
    async (score: number) => {
      if (!user) {
        return;
      }

      await uploadRankingToSupabase(user, score);
    },
    [user],
  );

  const handleGameCompleted = React.useCallback(async () => {
    const nextValue = Math.max(0, gamesUntilRewardedRef.current - 1);
    gamesUntilRewardedRef.current = nextValue;
    try {
      await AsyncStorage.setItem(ACTION_DOG_GAMES_UNTIL_REWARDED_KEY, String(nextValue));
    } catch (error) {
      if (__DEV__) {
        console.warn('[App] rewarded counter save failed', error);
      }
    }
  }, []);

  const handleStart = React.useCallback(async () => {
    setStarting(true);
    try {
      if (!rewardedCounterReady) {
        return;
      }

      const warmupPromise = audioWarmupRef.current ?? actionDogAudioManager.warmup();
      audioWarmupRef.current = warmupPromise;
      await warmupPromise;
      setAudioReady(true);

      if (gamesUntilRewardedRef.current <= 0) {
        const result = await rewardedAd.showIfEligible();
        if (result.shown) {
          gamesUntilRewardedRef.current = DEFAULT_GAMES_UNTIL_REWARDED;
          await AsyncStorage.setItem(ACTION_DOG_GAMES_UNTIL_REWARDED_KEY, String(DEFAULT_GAMES_UNTIL_REWARDED));
        } else if (__DEV__) {
          console.warn('[App] rewarded not shown before start', result.reason);
        }
      }

      setStarted(true);
    } catch (error) {
      if (__DEV__) {
        console.warn('[App] start blocked until audio ready', error);
      }
    } finally {
      setStarting(false);
    }
  }, [rewardedAd, rewardedCounterReady]);

  return (
    <SafeAreaProvider>
      {started ? (
        <ActionDogGameScreen
          onGoHome={() => setStarted(false)}
          onSubmitScore={handleSubmitScore}
          onGameCompleted={handleGameCompleted}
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
        />
      )}
    </SafeAreaProvider>
  );
}
