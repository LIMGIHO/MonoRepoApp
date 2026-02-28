import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { restartGame, setGamePhase, stepGame, tapLane } from '../../application/gameEngine';
import { GameState } from '../../domain/gameTypes';

const HIGH_SCORE_KEY = 'action-dog.high-score.v1';
const TICK_MS = 50;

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

  useEffect(() => {
    let mounted = true;

    AsyncStorage.getItem(HIGH_SCORE_KEY)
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
    const timer = setInterval(() => {
      setState((prev) => stepGame(prev, TICK_MS, Math.random));
    }, TICK_MS);

    return () => {
      clearInterval(timer);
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
    AsyncStorage.setItem(HIGH_SCORE_KEY, String(state.score)).catch(() => undefined);
  }, [bestScore, state.phase, state.score]);

  const selectLane = useCallback((lane: number) => {
    setTouchLane(lane);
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
    }, 140);
  }, []);

  const restart = useCallback(() => {
    setTouchLane(null);
    setState(restartGame(Math.random));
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
    restart,
    togglePause,
  };
};
