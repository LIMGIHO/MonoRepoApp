import React from 'react';
import { Platform, Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { actionDogAudioManager } from '../../infrastructure/audio/ActionDogAudioManager';
import { GameBoard } from '../components/GameBoard';
import { LaneCharacter } from '../components/LaneCharacter';
import { useActionDogGame } from '../hooks/useActionDogGame';
import { LANE_COUNT } from '../../domain/gameConstants';

const LANE_LABELS = ['LEFT', 'CENTER', 'RIGHT'] as const;

export function ActionDogGameScreen() {
  const insets = useSafeAreaInsets();
  const {
    state,
    bestScore,
    selectedLane,
    touchLane,
    elapsedSeconds,
    startLaneTouch,
    endLaneTouch,
    selectLane,
    queueLaneInput,
    queueDropInput,
    restart,
    togglePause,
  } = useActionDogGame();

  const activeLane = touchLane ?? selectedLane;
  const isTouchingLane = activeLane !== null;
  const swipeStartXRef = React.useRef<number | null>(null);
  const swipeStartYRef = React.useRef<number | null>(null);
  const swipeMovedRef = React.useRef(false);
  const swipeTriggeredRef = React.useRef(false);
  const gameOverMessage = '바닥선에 블록이 닿아 종료되었습니다.';
  const guideMessage =
    selectedLane === null
      ? '블록이 있는 열을 먼저 선택하세요.'
      : `${LANE_LABELS[selectedLane]}에서 이동할 대상 열을 선택하세요.`;
  const lastSnapshotRef = React.useRef({
    removedBlocks: state.removedBlocks,
    combo: state.combo,
    phase: state.phase,
    selectedLane: state.selectedLane,
    boardSig: JSON.stringify(state.board),
  });

  const triggerLaneInput = React.useCallback(
    (lane: number) => {
      startLaneTouch(lane);
      selectLane(lane);
      endLaneTouch();
    },
    [endLaneTouch, selectLane, startLaneTouch],
  );

  const queueLaneKeyboardInput = React.useCallback(
    (lane: number) => {
      startLaneTouch(lane);
      queueLaneInput(lane);
      endLaneTouch();
    },
    [endLaneTouch, queueLaneInput, startLaneTouch],
  );

  React.useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      return;
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      const isEnterKey =
        event.key === 'Enter' ||
        event.code === 'Enter' ||
        event.code === 'NumpadEnter' ||
        event.keyCode === 13;
      const isUpArrow = event.key === 'ArrowUp' || event.code === 'ArrowUp';

      if (isEnterKey || isUpArrow) {
        event.preventDefault();
        queueDropInput();
        return;
      }

      const lane =
        event.key === 'ArrowLeft' ? 0 : event.key === 'ArrowDown' ? 1 : event.key === 'ArrowRight' ? 2 : null;

      if (lane === null) {
        return;
      }

      event.preventDefault();
      queueLaneKeyboardInput(lane);
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
    };
  }, [queueDropInput, queueLaneKeyboardInput]);

  const handleSwipeGrant = React.useCallback((event: any) => {
    swipeStartXRef.current = event.nativeEvent.pageX;
    swipeStartYRef.current = event.nativeEvent.pageY;
    swipeMovedRef.current = false;
    swipeTriggeredRef.current = false;
  }, []);

  const handleSwipeMove = React.useCallback(
    (event: any) => {
      if (swipeTriggeredRef.current) {
        return;
      }

      const startY = swipeStartYRef.current;
      const startX = swipeStartXRef.current;
      if (startY == null || startX == null) {
        return;
      }

      const currentX = event.nativeEvent.pageX;
      const currentY = event.nativeEvent.pageY;
      const dy = currentY - startY;
      const dx = currentX - startX;

      if (Math.abs(dx) >= 8 || Math.abs(dy) >= 8) {
        swipeMovedRef.current = true;
      }

      if (dy >= 26 && Math.abs(dx) < 24) {
        queueDropInput();
        swipeTriggeredRef.current = true;
      }
    },
    [queueDropInput],
  );

  const handleSwipeEnd = React.useCallback(() => {
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;
    swipeMovedRef.current = false;
    swipeTriggeredRef.current = false;
  }, []);

  React.useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const keyCodeToLane = (keyCode: number): number | null => {
      if (keyCode === 21) {
        return 0;
      }
      if (keyCode === 20) {
        return 1;
      }
      if (keyCode === 22) {
        return 2;
      }
      return null;
    };

    try {
      const KeyEvent = require('react-native-keyevent').default as {
        onKeyDownListener: (handler: (event: { keyCode?: number }) => void) => void;
        removeKeyDownListener: () => void;
      };

      KeyEvent.onKeyDownListener((event) => {
        const keyCode = Number(event?.keyCode);
        if (keyCode === 66 || keyCode === 160 || keyCode === 19) {
          queueDropInput();
          return;
        }

        const lane = keyCodeToLane(keyCode);
        if (lane !== null) {
          queueLaneKeyboardInput(lane);
        }
      });

      return () => {
        KeyEvent.removeKeyDownListener();
      };
    } catch {
      return;
    }
  }, [queueDropInput, queueLaneKeyboardInput]);

  React.useEffect(() => {
    actionDogAudioManager.playBgm().catch(() => undefined);
    return () => {
      actionDogAudioManager.release().catch(() => undefined);
    };
  }, []);

  React.useEffect(() => {
    if (state.phase === 'paused' || state.phase === 'game_over') {
      actionDogAudioManager.pauseBgm().catch(() => undefined);
    } else {
      actionDogAudioManager.playBgm().catch(() => undefined);
    }
  }, [state.phase]);

  React.useEffect(() => {
    const prev = lastSnapshotRef.current;
    const boardSig = JSON.stringify(state.board);

    if (prev.phase !== 'game_over' && state.phase === 'game_over') {
      actionDogAudioManager.playSfx('game_over').catch(() => undefined);
    } else if (state.removedBlocks > prev.removedBlocks) {
      if (state.combo > 1 && state.combo > prev.combo) {
        actionDogAudioManager.playSfx('combo').catch(() => undefined);
      } else {
        actionDogAudioManager.playSfx('clear').catch(() => undefined);
      }
    } else if (
      prev.selectedLane !== null &&
      state.selectedLane === null &&
      prev.boardSig !== boardSig &&
      state.removedBlocks === prev.removedBlocks
    ) {
      actionDogAudioManager.playSfx('land').catch(() => undefined);
    }

    lastSnapshotRef.current = {
      removedBlocks: state.removedBlocks,
      combo: state.combo,
      phase: state.phase,
      selectedLane: state.selectedLane,
      boardSig,
    };
  }, [state.board, state.combo, state.phase, state.removedBlocks, state.selectedLane]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      <View style={[styles.container, { paddingTop: insets.top + 4, paddingBottom: insets.bottom + 20 }]}>
        <View style={styles.headerCard}>
          <View style={styles.titleGroup}>
            <Text style={styles.title}>ACTION DOG</Text>
            <Pressable style={styles.pauseButtonUnderTitle} onPress={togglePause}>
              <Text style={styles.pauseButtonUnderTitleText}>
                {state.phase === 'paused' ? '재개' : '일시정지'}
              </Text>
            </Pressable>
            <Text style={styles.subtitle}>엄마의 3단정리 룰 반영</Text>
            <Text style={styles.guideText}>{guideMessage}</Text>
          </View>
          <LaneCharacter lane={activeLane} isTouching={isTouchingLane} />
        </View>

        <View style={styles.metricsCard}>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>SCORE</Text>
            <Text style={styles.metricValue}>{state.score}</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>BEST</Text>
            <Text style={styles.metricValue}>{bestScore}</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>COMBO</Text>
            <Text style={styles.metricValue}>{state.combo}</Text>
          </View>
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>TIME</Text>
            <Text style={styles.metricValue}>{elapsedSeconds}s</Text>
          </View>
        </View>

        <View
          style={styles.boardArea}
          onTouchStart={handleSwipeGrant}
          onTouchMove={handleSwipeMove}
          onTouchEnd={handleSwipeEnd}
          onTouchCancel={handleSwipeEnd}
        >
          <GameBoard board={state.board} selectedLane={selectedLane} touchLane={touchLane} />
          <View style={styles.touchLaneOverlay} pointerEvents="box-none">
            {Array.from({ length: LANE_COUNT }).map((_, index) => (
              <Pressable
                key={`touch-lane-${index}`}
                style={styles.touchLaneZone}
                onPress={() => {
                  if (swipeMovedRef.current || swipeTriggeredRef.current) {
                    return;
                  }
                  startLaneTouch(index);
                  selectLane(index);
                  endLaneTouch();
                }}
              />
            ))}
          </View>
          <View pointerEvents="none" style={styles.touchGuideOverlay}>
            <View style={styles.touchGuideLine} />
            <View style={styles.touchGuideLine} />
          </View>
        </View>

        {state.phase === 'game_over' ? (
          <View style={styles.gameOverOverlay}>
            <View style={styles.gameOverCard}>
              <Text style={styles.gameOverTitle}>GAME OVER</Text>
              <Text style={styles.gameOverScore}>최종 점수 {state.score}</Text>
              <Text style={styles.gameOverSub}>{gameOverMessage}</Text>
              <Pressable style={styles.gameOverRestartButton} onPress={restart}>
                <Text style={styles.primaryButtonText}>다시 시작</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#0b0f1f',
  },
  container: {
    flex: 1,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 6,
    gap: 4,
    alignItems: 'center',
  },
  pauseButtonUnderTitle: {
    marginTop: 2,
    width: 92,
    height: 28,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e2642',
    borderColor: '#53608b',
    borderWidth: 1,
  },
  pauseButtonUnderTitleText: {
    color: '#ffffff',
    fontSize: 11,
    fontWeight: '800',
  },
  headerCard: {
    width: '100%',
    backgroundColor: '#141b35',
    borderColor: '#2f3a69',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titleGroup: {
    flex: 1,
  },
  title: {
    color: '#f8f9ff',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  subtitle: {
    marginTop: 2,
    color: '#98a3cc',
    fontSize: 10,
    fontWeight: '600',
  },
  guideText: {
    marginTop: 2,
    color: '#d3dcff',
    fontSize: 10,
    fontWeight: '700',
  },
  metricsCard: {
    width: '100%',
    backgroundColor: '#10162d',
    borderColor: '#2a355f',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricItem: {
    alignItems: 'center',
    minWidth: 72,
  },
  metricLabel: {
    color: '#98a3cc',
    fontWeight: '700',
    fontSize: 10,
  },
  metricValue: {
    marginTop: 1,
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 16,
  },
  boardArea: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 2,
    paddingBottom: 0,
  },
  touchLaneOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
  },
  touchLaneZone: {
    flex: 1,
  },
  touchGuideOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'stretch',
  },
  touchGuideLine: {
    width: 1,
    marginVertical: 6,
    backgroundColor: 'rgba(163, 184, 255, 0.18)',
  },
  gameOverRestartButton: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#4d72f8',
    borderColor: '#92abff',
    borderWidth: 1,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
  },
  gameOverOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 10, 20, 0.78)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  gameOverCard: {
    width: '100%',
    backgroundColor: '#161f3d',
    borderColor: '#4f65b0',
    borderWidth: 1,
    borderRadius: 16,
    padding: 16,
    gap: 10,
    alignItems: 'center',
  },
  gameOverTitle: {
    color: '#f7f8ff',
    fontSize: 28,
    fontWeight: '900',
  },
  gameOverScore: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '800',
  },
  gameOverSub: {
    color: '#a8b3de',
    fontSize: 13,
    fontWeight: '600',
  },
});
