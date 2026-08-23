import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { activateBoardItem, forceDropRow, restartGame, setGamePhase, stepGame, tapLane } from '../../application/gameEngine';
import { mergeRunIntoStats, parsePersonalStats } from '../../application/personalStats';
import {
  ACTION_DOG_BEST_COMBO_KEY,
  ACTION_DOG_COMPLETED_GAMES_KEY,
  ACTION_DOG_HIGH_SCORE_KEY,
} from '../../application/storageKeys';
import { GameState } from '../../domain/gameTypes';

const TICK_MS = 50;
const MAX_INPUT_QUEUE = 32;
const MAX_INPUTS_PER_TICK = 3;

type PendingInput = { type: 'lane'; lane: number } | { type: 'drop' };

// Defensive singleton guard for the game loop interval.
// If a previous screen instance fails to unmount in time, we still keep one loop.
let activeGameLoopTimer: ReturnType<typeof setInterval> | null = null;

const toNumber = (value: string | null): number => {
  if (!value) {
    return 0;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const useActionDogGame = () => {
  const [state, setState] = useState<GameState>(() => restartGame(Math.random));
  const [bestScore, setBestScore] = useState(0);
  // 이번 판이 시작될 때의 최고 점수. 아래 game_over effect가 bestScore를 신기록으로
  // 즉시 덮어쓰기 때문에, 게임오버 화면처럼 "직전 기록과 얼마나 차이났나"를 보여줘야 하는
  // 쪽은 bestScore가 아니라 이 값을 기준으로 삼아야 한다.
  const [bestScoreBeforeRun, setBestScoreBeforeRun] = useState(0);
  // restart(로컬 재시작)에서 최신 bestScore를 읽어야 하는데, 콜백을 매번 새로 만들지 않기 위해
  // state와 같은 값을 ref에도 들고 있는다.
  const bestScoreRef = useRef(0);
  const [touchLane, setTouchLane] = useState<number | null>(null);
  const touchReleaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputQueueRef = useRef<PendingInput[]>([]);

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(ACTION_DOG_HIGH_SCORE_KEY)
      .then((stored) => {
        if (!mounted) {
          return;
        }
        const loaded = toNumber(stored);
        bestScoreRef.current = loaded;
        setBestScore(loaded);
        setBestScoreBeforeRun(loaded);
      })
      .catch(() => {
        if (mounted) {
          bestScoreRef.current = 0;
          setBestScore(0);
          setBestScoreBeforeRun(0);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    return () => {
      if (touchReleaseTimerRef.current) {
        clearTimeout(touchReleaseTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (activeGameLoopTimer) {
      clearInterval(activeGameLoopTimer);
      activeGameLoopTimer = null;
    }

    const timer = setInterval(() => {
      setState((prev) => {
        let next = stepGame(prev, TICK_MS, Math.random);
        if (next.phase !== 'playing') {
          inputQueueRef.current = [];
          return next;
        }

        const consumeCount = Math.min(MAX_INPUTS_PER_TICK, inputQueueRef.current.length);
        for (let index = 0; index < consumeCount; index += 1) {
          const input = inputQueueRef.current.shift();
          if (!input) {
            break;
          }

          next = input.type === 'drop' ? forceDropRow(next, Math.random) : tapLane(next, input.lane);
        }

        return next;
      });
    }, TICK_MS);
    activeGameLoopTimer = timer;

    return () => {
      clearInterval(timer);
      if (activeGameLoopTimer === timer) {
        activeGameLoopTimer = null;
      }
    };
  }, []);

  useEffect(() => {
    if (state.phase !== 'game_over') {
      return;
    }

    if (state.score <= bestScore) {
      return;
    }

    // bestScoreBeforeRun은 의도적으로 건드리지 않는다. 게임오버 화면이 이 판의 결과를
    // 직전 기록과 비교해야 하므로 판이 끝난 뒤에도 기준선은 그대로 유지돼야 한다.
    bestScoreRef.current = state.score;
    setBestScore(state.score);
    // 저장은 아래 개인 기록 effect가 세 값(점수·콤보·플레이 횟수)을 한꺼번에 담당한다.
    // 여기서 또 쓰면 같은 키에 두 번 쓰게 되고, 신기록일 때만 저장되는 경로가 하나 더 생긴다.
  }, [bestScore, state.phase, state.score]);

  // 한 판이 끝날 때마다 개인 기록을 갱신한다. 위 effect와 달리 신기록이 아니어도 실행돼야
  // 플레이 횟수가 쌓이고, 점수는 못 넘었지만 콤보만 신기록인 판도 반영된다.
  const recordedGameOverRef = useRef(false);

  useEffect(() => {
    if (state.phase !== 'game_over') {
      // 다음 판을 위해 잠금을 푼다.
      recordedGameOverRef.current = false;
      return;
    }

    // game_over 상태에서 리렌더가 여러 번 일어나도 플레이 횟수는 한 번만 늘어야 한다.
    if (recordedGameOverRef.current) {
      return;
    }
    recordedGameOverRef.current = true;

    const score = state.score;
    const combo = state.bestCombo;

    void (async () => {
      try {
        const stored = await AsyncStorage.multiGet([
          ACTION_DOG_HIGH_SCORE_KEY,
          ACTION_DOG_BEST_COMBO_KEY,
          ACTION_DOG_COMPLETED_GAMES_KEY,
        ]);
        const byKey = Object.fromEntries(stored) as Record<string, string | null>;
        const merged = mergeRunIntoStats(
          parsePersonalStats({
            bestScore: byKey[ACTION_DOG_HIGH_SCORE_KEY],
            bestCombo: byKey[ACTION_DOG_BEST_COMBO_KEY],
            playCount: byKey[ACTION_DOG_COMPLETED_GAMES_KEY],
          }),
          { score, combo },
        );

        await AsyncStorage.multiSet([
          [ACTION_DOG_HIGH_SCORE_KEY, String(merged.bestScore)],
          [ACTION_DOG_BEST_COMBO_KEY, String(merged.bestCombo)],
          [ACTION_DOG_COMPLETED_GAMES_KEY, String(merged.playCount)],
        ]);
      } catch (error) {
        // 기록 저장 실패가 게임 진행을 막아서는 안 된다.
        if (__DEV__) {
          console.warn('[useActionDogGame] personal stats save failed', error);
        }
      }
    })();
  }, [state.bestCombo, state.phase, state.score]);

  const enqueueInput = useCallback((input: PendingInput) => {
    const queue = inputQueueRef.current;
    if (queue.length >= MAX_INPUT_QUEUE) {
      queue.shift();
    }
    queue.push(input);
  }, []);

  const queueLaneInput = useCallback(
    (lane: number) => {
      enqueueInput({ type: 'lane', lane });
    },
    [enqueueInput],
  );

  const queueDropInput = useCallback(() => {
    enqueueInput({ type: 'drop' });
  }, [enqueueInput]);

  const selectLane = useCallback((lane: number) => {
    setState((prev) => tapLane(prev, lane));
  }, []);

  const startLaneTouch = useCallback((lane: number) => {
    if (touchReleaseTimerRef.current) {
      clearTimeout(touchReleaseTimerRef.current);
      touchReleaseTimerRef.current = null;
    }
    setTouchLane(lane);
  }, []);

  const endLaneTouch = useCallback(() => {
    if (touchReleaseTimerRef.current) {
      clearTimeout(touchReleaseTimerRef.current);
    }

    touchReleaseTimerRef.current = setTimeout(() => {
      setTouchLane(null);
      touchReleaseTimerRef.current = null;
    }, 320);
  }, []);

  const restart = useCallback(() => {
    setTouchLane(null);
    inputQueueRef.current = [];
    // 새 판이 시작되므로 비교 기준선을 직전 판까지 반영된 최고 점수로 옮긴다.
    setBestScoreBeforeRun(bestScoreRef.current);
    setState(restartGame(Math.random));
  }, []);

  const dropOneRow = useCallback(() => {
    setTouchLane(null);
    setState((prev) => forceDropRow(prev, Math.random));
  }, []);

  const activateItemAt = useCallback((row: number, lane: number) => {
    setTouchLane(null);
    setState((prev) => activateBoardItem(prev, row, lane));
  }, []);

  const togglePause = useCallback(() => {
    setState((prev) => {
      if (prev.phase === 'playing') {
        return setGamePhase(prev, 'paused');
      }
      if (prev.phase === 'paused') {
        return setGamePhase(prev, 'playing');
      }
      return prev;
    });
  }, []);

  const elapsedSeconds = useMemo(() => Math.floor(state.elapsedMs / 1000), [state.elapsedMs]);

  return {
    state,
    bestScore,
    bestScoreBeforeRun,
    selectedLane: state.selectedLane,
    touchLane,
    elapsedSeconds,
    startLaneTouch,
    endLaneTouch,
    selectLane,
    dropOneRow,
    queueLaneInput,
    queueDropInput,
    activateItemAt,
    restart,
    togglePause,
  };
};
