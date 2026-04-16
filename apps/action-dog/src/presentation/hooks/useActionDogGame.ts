import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { activateBoardItem, forceDropRow, restartGame, setGamePhase, stepGame, tapLane } from '../../application/gameEngine';
import { ACTION_DOG_HIGH_SCORE_KEY } from '../../application/storageKeys';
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
        setBestScore(toNumber(stored));
      })
      .catch(() => {
        if (mounted) {
          setBestScore(0);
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

    setBestScore(state.score);
    AsyncStorage.setItem(ACTION_DOG_HIGH_SCORE_KEY, String(state.score)).catch(() => undefined);
  }, [bestScore, state.phase, state.score]);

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
