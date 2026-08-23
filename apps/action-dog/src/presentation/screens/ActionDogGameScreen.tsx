import React from 'react';
import { Alert, Animated, BackHandler, Easing, Image, Platform, Pressable, SafeAreaView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { resolveChallengeResult } from '../../application/challengeLink';
import { formatGameOverHighlight, resolveGameOverHighlight } from '../../application/gameOverSummary';
import { resolveGameBackAction } from '../../application/navigationGuard';
import { buildResultShareText, formatShareDateLabel } from '../../application/resultShareText';
import { PLAY_STORE_URL } from '../../application/scoreShare';
import { actionDogAudioManager } from '../../infrastructure/audio/ActionDogAudioManager';
import { shareScoreCard } from '../../infrastructure/share/scoreCardShare';
import { GameBoard } from '../components/GameBoard';
import { LaneCharacter } from '../components/LaneCharacter';
import { SCORE_CARD_SIZE, ScoreCardCanvas } from '../components/ScoreCardCanvas';
import { useActionDogGame } from '../hooks/useActionDogGame';
import { LANE_COUNT } from '../../domain/gameConstants';
import { SpecialItemEffectKind } from '../../domain/gameTypes';

const LANE_LABELS = ['LEFT', 'CENTER', 'RIGHT'] as const;
const SPECIAL_ITEM_EFFECT_IMAGES: Record<SpecialItemEffectKind, ReturnType<typeof require>> = {
  time_stop: require('../../../assets/effects/time_stop_effect.png'),
  color_clear: require('../../../assets/effects/color_clear_effect.png'),
  board_clear: require('../../../assets/effects/item_board_clear.png'),
};

const resolveLaneFromTouch = (touchX: number, width: number): number => {
  if (width <= 0) {
    return 1;
  }

  const ratio = touchX / width;
  if (ratio <= 0.28) {
    return 0;
  }
  if (ratio >= 0.72) {
    return 2;
  }
  return 1;
};

interface ActionDogGameScreenProps {
  onGoHome: () => void;
  onRestartRun?: () => Promise<void> | void;
  restartLoading?: boolean;
  onSubmitScore?: (score: number) => Promise<void> | void;
  onGameCompleted?: () => Promise<void> | void;
  challengeScore?: number | null;
}

type CelebrationPopup = {
  id: number;
  title: string;
  value: string;
  left: number;
  top: number;
  rotate: string;
  accentColor: string;
  borderColor: string;
  backgroundColor: string;
  titleColor: string;
  valueColor: string;
  opacity: Animated.Value;
  scale: Animated.Value;
  translateY: Animated.Value;
};

export function ActionDogGameScreen({
  onGoHome,
  onRestartRun,
  restartLoading = false,
  onSubmitScore,
  onGameCompleted,
  challengeScore,
}: ActionDogGameScreenProps) {
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const {
    state,
    bestScore,
    bestScoreBeforeRun,
    selectedLane,
    touchLane,
    elapsedSeconds,
    startLaneTouch,
    endLaneTouch,
    selectLane,
    queueLaneInput,
    queueDropInput,
    activateItemAt,
    restart,
    togglePause,
  } = useActionDogGame();

  const activeLane = touchLane ?? selectedLane;
  const isTouchingLane = activeLane !== null;
  const swipeStartXRef = React.useRef<number | null>(null);
  const swipeStartYRef = React.useRef<number | null>(null);
  const swipeMovedRef = React.useRef(false);
  const swipeTriggeredRef = React.useRef(false);
  const submittedGameOverRef = React.useRef<string | null>(null);
  const prevPhaseRef = React.useRef(state.phase);
  const boardAreaRef = React.useRef<View | null>(null);
  const boardLeftRef = React.useRef(0);
  const boardWidthRef = React.useRef(0);
  const scoreCardRef = React.useRef<View | null>(null);
  const [sharing, setSharing] = React.useState(false);
  const [sharingText, setSharingText] = React.useState(false);
  const [specialItemEffect, setSpecialItemEffect] = React.useState<SpecialItemEffectKind | null>(null);
  const [celebrationPopups, setCelebrationPopups] = React.useState<CelebrationPopup[]>([]);
  const effectOpacity = React.useRef(new Animated.Value(0)).current;
  const effectScale = React.useRef(new Animated.Value(0.92)).current;
  const effectRunIdRef = React.useRef(0);
  const comboPopupIdRef = React.useRef(0);
  const announcedMillionUnitRef = React.useRef(0);
  const hasAnnouncedNewRecordRef = React.useRef(false);
  // 종료 사유("바닥선에 닿았다")는 화면을 보면 자명하므로 문구로 반복하지 않는다.
  // 대신 "직전 기록과의 거리"를 앞세워 재시작 동기를 만든다.
  const gameOverHighlight = resolveGameOverHighlight(state.score, bestScoreBeforeRun);
  const challengeOutcome =
    challengeScore != null
      ? { kind: resolveChallengeResult(state.score, challengeScore), target: challengeScore }
      : null;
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
  const spawnCelebrationPopup = React.useCallback(
    ({
      title,
      value,
      accentColor,
      borderColor,
      backgroundColor,
      titleColor,
      valueColor,
      minTop = 150,
    }: {
      title: string;
      value: string;
      accentColor: string;
      borderColor: string;
      backgroundColor: string;
      titleColor: string;
      valueColor: string;
      minTop?: number;
    }) => {
      const popupId = comboPopupIdRef.current++;
      const popup: CelebrationPopup = {
        id: popupId,
        title,
        value,
        left: Math.max(24, Math.min(windowWidth - 172, 26 + Math.random() * Math.max(40, windowWidth - 212))),
        top: Math.max(minTop, Math.min(windowHeight - 240, minTop + Math.random() * Math.max(70, windowHeight - (minTop + 210)))),
        rotate: `${-10 + Math.random() * 20}deg`,
        accentColor,
        borderColor,
        backgroundColor,
        titleColor,
        valueColor,
        opacity: new Animated.Value(0),
        scale: new Animated.Value(0.56),
        translateY: new Animated.Value(18),
      };

      setCelebrationPopups((prevPopups) => [...prevPopups, popup]);

      Animated.sequence([
        Animated.parallel([
          Animated.timing(popup.opacity, {
            toValue: 1,
            duration: 110,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.spring(popup.scale, {
            toValue: 1.08,
            tension: 150,
            friction: 8,
            useNativeDriver: true,
          }),
          Animated.timing(popup.translateY, {
            toValue: -6,
            duration: 180,
            easing: Easing.out(Easing.cubic),
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(popup.opacity, {
            toValue: 0,
            duration: 320,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(popup.scale, {
            toValue: 0.92,
            duration: 320,
            easing: Easing.inOut(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(popup.translateY, {
            toValue: -30,
            duration: 320,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
        ]),
      ]).start(() => {
        setCelebrationPopups((prevPopups) => prevPopups.filter((item) => item.id !== popupId));
      });
    },
    [windowHeight, windowWidth],
  );

  const queueLaneKeyboardInput = React.useCallback(
    (lane: number) => {
      startLaneTouch(lane);
      queueLaneInput(lane);
      endLaneTouch();
    },
    [endLaneTouch, queueLaneInput, startLaneTouch],
  );

  const handleShareResult = React.useCallback(async () => {
    if (sharing) {
      return;
    }
    setSharing(true);
    try {
      const result = await shareScoreCard(scoreCardRef, state.score);
      if (!result.shared) {
        if (__DEV__) {
          console.warn('[ActionDog] score card share not completed', result.reason);
        }
        Alert.alert('공유 실패', '공유하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setSharing(false);
    }
  }, [sharing, state.score]);

  // 텍스트 결과 공유. 이미지 공유와 별개의 경로다.
  //
  // expo-sharing은 파일을 넘기는 API라 텍스트만 보낼 수 없다. 그래서 RN 기본 Share를 쓴다.
  // 카카오톡·디스코드는 이미지를 첨부로 취급해 대화에서 눌러야 열리지만, 텍스트는
  // 말풍선에 그대로 펼쳐지므로 스크롤만으로 읽히고 어디든 붙여넣을 수 있다.
  const handleShareText = React.useCallback(async () => {
    if (sharingText) {
      return;
    }
    setSharingText(true);
    try {
      const message = buildResultShareText({
        score: state.score,
        bestCombo: state.bestCombo,
        board: state.board,
        dateLabel: formatShareDateLabel(new Date()),
        // 웹 빌드를 배포하면 이 값을 웹 주소로 바꾼다. 그래야 받는 사람이 설치 없이
        // 링크만 눌러 바로 플레이할 수 있고, 공유 루프의 전환율이 올라간다.
        playUrl: PLAY_STORE_URL,
      });

      await Share.share({ message });
    } catch (error) {
      if (__DEV__) {
        console.warn('[ActionDog] result text share failed', error);
      }
      Alert.alert('공유 실패', '공유하지 못했어요. 잠시 후 다시 시도해 주세요.');
    } finally {
      setSharingText(false);
    }
  }, [sharingText, state.bestCombo, state.board, state.score]);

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

  React.useEffect(() => {
    if (Platform.OS !== 'android') {
      return;
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      return resolveGameBackAction(state.phase) === 'consume';
    });

    return () => {
      subscription.remove();
    };
  }, [state.phase]);

  const handleSwipeGrant = React.useCallback((event: any) => {
    const latestTouch =
      Array.isArray(event.nativeEvent.changedTouches) && event.nativeEvent.changedTouches.length > 0
        ? event.nativeEvent.changedTouches[event.nativeEvent.changedTouches.length - 1]
        : event.nativeEvent;

    const pageX = latestTouch?.pageX ?? event.nativeEvent.pageX ?? 0;
    const pageY = latestTouch?.pageY ?? event.nativeEvent.pageY ?? 0;
    const relativeX = pageX - boardLeftRef.current;
    const lane = resolveLaneFromTouch(relativeX, boardWidthRef.current);

    swipeStartXRef.current = pageX;
    swipeStartYRef.current = pageY;
    swipeMovedRef.current = false;
    swipeTriggeredRef.current = false;
    startLaneTouch(lane);
    selectLane(lane);
  }, [selectLane, startLaneTouch]);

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
    endLaneTouch();
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;
    swipeMovedRef.current = false;
    swipeTriggeredRef.current = false;
  }, [endLaneTouch]);

  // 보드 입력을 플랫폼별로 나눈다.
  //
  // 네이티브는 기존과 동일하게 원시 터치 이벤트를 쓴다.
  //
  // 웹에서는 onTouch*가 터치 지원 입력에서만 발생하므로 데스크톱 마우스로는
  // 보드를 아예 조작할 수 없다(시간은 흐르지만 레인 선택이 안 된다). react-native-web은
  // RN 리스폰더 시스템을 마우스·터치 양쪽 위에 구현해두었으므로 웹에서는 그쪽을 쓴다.
  //
  // 두 방식을 동시에 걸지 않는 이유: 모바일 웹에서는 둘 다 발화해 handleSwipeGrant가
  // 두 번 실행되고, 그러면 한 번의 탭이 "열 선택 + 이동"으로 처리돼 버린다.
  //
  // 핸들러들은 이미 nativeEvent.pageX/pageY를 폴백으로 읽고 있어 리스폰더 이벤트
  // 형태를 그대로 받을 수 있다.
  const boardInputHandlers =
    Platform.OS === 'web'
      ? {
          onStartShouldSetResponder: () => true,
          onMoveShouldSetResponder: () => true,
          onResponderGrant: handleSwipeGrant,
          onResponderMove: handleSwipeMove,
          onResponderRelease: handleSwipeEnd,
          onResponderTerminate: handleSwipeEnd,
        }
      : {
          onTouchStart: handleSwipeGrant,
          onTouchMove: handleSwipeMove,
          onTouchEnd: handleSwipeEnd,
          onTouchCancel: handleSwipeEnd,
        };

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
    actionDogAudioManager.warmup().catch((error) => {
      if (__DEV__) {
        console.warn('[ActionDogGameScreen] audio warmup failed', error);
      }
    });
  }, []);

  React.useEffect(() => {
    if (prevPhaseRef.current === 'game_over' || state.phase !== 'game_over') {
      prevPhaseRef.current = state.phase;
      return;
    }

    prevPhaseRef.current = state.phase;
    if (!onGameCompleted) {
      return;
    }

    Promise.resolve(onGameCompleted()).catch((error) => {
      if (__DEV__) {
        console.warn('[ActionDogGameScreen] game completed handler failed', error);
      }
    });
  }, [onGameCompleted, state.phase]);

  React.useEffect(() => {
    if (state.phase !== 'game_over') {
      submittedGameOverRef.current = null;
      return;
    }

    if (!onSubmitScore) {
      return;
    }

    const submissionKey = `${state.score}:${state.elapsedMs}:${state.removedBlocks}`;
    if (submittedGameOverRef.current === submissionKey) {
      return;
    }

    submittedGameOverRef.current = submissionKey;
    Promise.resolve(onSubmitScore(state.score)).catch((error) => {
      if (__DEV__) {
        console.warn('[ActionDogGameScreen] score submission failed', error);
      }
    });
  }, [onSubmitScore, state.elapsedMs, state.phase, state.removedBlocks, state.score]);

  React.useEffect(() => {
    if (state.phase !== 'playing') {
      hasAnnouncedNewRecordRef.current = false;
      return;
    }

    const currentMillionUnit = Math.floor(state.score / 1_000_000);
    if (currentMillionUnit > announcedMillionUnitRef.current) {
      for (let nextUnit = announcedMillionUnitRef.current + 1; nextUnit <= currentMillionUnit; nextUnit += 1) {
        spawnCelebrationPopup({
          title: 'MILLION BREAK',
          value: `${nextUnit * 100}만점`,
          accentColor: '#ff8f66',
          borderColor: '#ffd36a',
          backgroundColor: 'rgba(67, 28, 17, 0.92)',
          titleColor: '#ffe3a6',
          valueColor: '#ffffff',
          minTop: 132,
        });
      }
      actionDogAudioManager.playSfx('combo').catch((error) => {
        if (__DEV__) {
          console.warn('[ActionDogGameScreen] million break sfx failed', error);
        }
      });
      announcedMillionUnitRef.current = currentMillionUnit;
    }

    if (!hasAnnouncedNewRecordRef.current && state.score > bestScore) {
      hasAnnouncedNewRecordRef.current = true;
      spawnCelebrationPopup({
        title: 'NEW RECORD',
        value: `${state.score.toLocaleString()}점`,
        accentColor: '#ff7be6',
        borderColor: '#9ee5ff',
        backgroundColor: 'rgba(27, 20, 67, 0.92)',
        titleColor: '#ffd6ff',
        valueColor: '#ffffff',
        minTop: 196,
      });
      actionDogAudioManager.playSfx('combo').catch((error) => {
        if (__DEV__) {
          console.warn('[ActionDogGameScreen] new record combo sfx failed', error);
        }
      });
      setTimeout(() => {
        actionDogAudioManager.playSfx('clear').catch((error) => {
          if (__DEV__) {
            console.warn('[ActionDogGameScreen] new record clear sfx failed', error);
          }
        });
      }, 70);
    }
  }, [bestScore, spawnCelebrationPopup, state.phase, state.score]);

  React.useEffect(() => {
    const prev = lastSnapshotRef.current;
    const boardSig = JSON.stringify(state.board);

    if (prev.phase !== 'game_over' && state.phase === 'game_over') {
      actionDogAudioManager.playSfx('game_over').catch((error) => {
        if (__DEV__) {
          console.warn('[ActionDogGameScreen] game_over sfx failed', error);
        }
      });
    } else if (state.removedBlocks > prev.removedBlocks) {
      if (state.combo > 1 && state.combo > prev.combo) {
        spawnCelebrationPopup({
          title: 'COMBO!',
          value: `${state.combo} HIT`,
          accentColor: '#ff89db',
          borderColor: '#ffd56a',
          backgroundColor: 'rgba(36, 21, 61, 0.9)',
          titleColor: '#fff3b0',
          valueColor: '#ffffff',
          minTop: 150,
        });

        actionDogAudioManager.playSfx('combo').catch((error) => {
          if (__DEV__) {
            console.warn('[ActionDogGameScreen] combo sfx failed', error);
          }
        });
      } else {
        actionDogAudioManager.playSfx('clear').catch((error) => {
          if (__DEV__) {
            console.warn('[ActionDogGameScreen] clear sfx failed', error);
          }
        });
      }
    } else if (
      prev.selectedLane !== null &&
      state.selectedLane === null &&
      prev.boardSig !== boardSig &&
      state.removedBlocks === prev.removedBlocks
    ) {
      actionDogAudioManager.playSfx('land').catch((error) => {
        if (__DEV__) {
          console.warn('[ActionDogGameScreen] land sfx failed', error);
        }
      });
    }

    lastSnapshotRef.current = {
      removedBlocks: state.removedBlocks,
      combo: state.combo,
      phase: state.phase,
      selectedLane: state.selectedLane,
      boardSig,
    };
  }, [spawnCelebrationPopup, state.board, state.combo, state.phase, state.removedBlocks, state.selectedLane]);

  React.useEffect(() => {
    if (!state.lastTriggeredSpecialEffect) {
      return;
    }

    effectRunIdRef.current += 1;
    const runId = effectRunIdRef.current;
    const nextEffect = state.lastTriggeredSpecialEffect;
    setSpecialItemEffect(nextEffect);
    effectOpacity.stopAnimation();
    effectScale.stopAnimation();
    effectOpacity.setValue(0);
    effectScale.setValue(nextEffect === 'time_stop' ? 0.82 : nextEffect === 'board_clear' ? 0.68 : 0.72);
    const peakOpacity = nextEffect === 'time_stop' ? 0.72 : nextEffect === 'board_clear' ? 0.62 : 0.58;

    Animated.sequence([
      Animated.parallel([
        Animated.timing(effectOpacity, {
          toValue: peakOpacity,
          duration: nextEffect === 'time_stop' ? 70 : nextEffect === 'board_clear' ? 100 : 95,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(effectScale, {
          toValue: nextEffect === 'time_stop' ? 1.04 : nextEffect === 'board_clear' ? 1.18 : 1.14,
          tension: 110,
          friction: nextEffect === 'time_stop' ? 10 : nextEffect === 'board_clear' ? 7 : 8,
          useNativeDriver: true,
        }),
      ]),
      ...(nextEffect === 'time_stop'
        ? []
        : [
            Animated.timing(effectScale, {
              toValue: nextEffect === 'board_clear' ? 1.04 : 1.01,
              duration: nextEffect === 'board_clear' ? 95 : 85,
              easing: Easing.out(Easing.quad),
              useNativeDriver: true,
            }),
          ]),
      Animated.delay(nextEffect === 'time_stop' ? 40 : nextEffect === 'board_clear' ? 90 : 70),
      Animated.parallel([
        Animated.timing(effectOpacity, {
          toValue: 0,
          duration: nextEffect === 'time_stop' ? 90 : nextEffect === 'board_clear' ? 125 : 115,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(effectScale, {
          toValue: nextEffect === 'time_stop' ? 0.9 : nextEffect === 'board_clear' ? 0.98 : 0.96,
          duration: nextEffect === 'time_stop' ? 90 : nextEffect === 'board_clear' ? 125 : 115,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
    ]).start(() => {
      if (effectRunIdRef.current === runId) {
        setSpecialItemEffect(null);
      }
    });
  }, [effectOpacity, effectScale, state.lastTriggeredSpecialEffect, state.lastTriggeredSpecialEffectId]);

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
          <View style={styles.metricItem}>
            <Text style={styles.metricLabel}>MOVE</Text>
            <Text style={styles.metricValue}>{state.moveCount}</Text>
          </View>
        </View>

        <View
          ref={boardAreaRef}
          style={styles.boardArea}
          onLayout={(event) => {
            boardWidthRef.current = event.nativeEvent.layout.width;
            boardAreaRef.current?.measureInWindow((x) => {
              boardLeftRef.current = x;
            });
          }}
          {...boardInputHandlers}
        >
          <GameBoard
            board={state.board}
            selectedLane={selectedLane}
            touchLane={touchLane}
            clearedCells={state.lastClearedCells}
            elapsedMs={state.elapsedMs}
            score={state.score}
            onActivateItem={activateItemAt}
          />
          <View pointerEvents="none" style={styles.touchGuideOverlay}>
            <View style={styles.touchGuideLine} />
            <View style={styles.touchGuideLine} />
          </View>
          {state.phase === 'paused' ? (
            <View style={styles.pausedBoardOverlay}>
              <View style={styles.pausedBoardOverlayDim} />
              <Image
                source={SPECIAL_ITEM_EFFECT_IMAGES.time_stop}
                resizeMode="contain"
                style={[styles.pausedBoardEffectImage, styles.pausedBoardEffectImageLeft]}
              />
              <Image
                source={SPECIAL_ITEM_EFFECT_IMAGES.time_stop}
                resizeMode="contain"
                style={styles.pausedBoardEffectImage}
              />
              <Image
                source={SPECIAL_ITEM_EFFECT_IMAGES.time_stop}
                resizeMode="contain"
                style={[styles.pausedBoardEffectImage, styles.pausedBoardEffectImageRight]}
              />
              <View style={styles.pausedBoardBadge}>
                <Text style={styles.pausedBoardBadgeTitle}>PAUSED</Text>
                <Text style={styles.pausedBoardBadgeSub}>보드 확인 방지 중</Text>
                <View style={styles.pausedBoardButtonRow}>
                  <Pressable style={[styles.pausedBoardButton, styles.pausedBoardHomeButton]} onPress={onGoHome}>
                    <Text style={styles.pausedBoardHomeButtonText}>메인화면</Text>
                  </Pressable>
                  <Pressable style={[styles.pausedBoardButton, styles.pausedBoardResumeButton]} onPress={togglePause}>
                    <Text style={styles.pausedBoardResumeButtonText}>재개</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        {specialItemEffect ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.specialItemEffectOverlay,
              {
                opacity: effectOpacity,
                transform: [{ scale: effectScale }],
              },
            ]}
          >
            <Image
              source={SPECIAL_ITEM_EFFECT_IMAGES[specialItemEffect]}
              resizeMode="contain"
              style={styles.specialItemEffectImage}
            />
          </Animated.View>
        ) : null}

        {celebrationPopups.map((popup) => (
          <Animated.View
            key={popup.id}
            pointerEvents="none"
            style={[
              styles.comboPopup,
              {
                left: popup.left,
                top: popup.top,
                borderColor: popup.borderColor,
                backgroundColor: popup.backgroundColor,
                opacity: popup.opacity,
                transform: [{ translateY: popup.translateY }, { scale: popup.scale }, { rotate: popup.rotate }],
              },
            ]}
          >
            <View style={[styles.comboPopupAccent, { backgroundColor: popup.accentColor }]} />
            <Text style={[styles.comboPopupTitle, { color: popup.titleColor }]}>{popup.title}</Text>
            <Text style={[styles.comboPopupValue, { color: popup.valueColor }]}>{popup.value}</Text>
          </Animated.View>
        ))}

        {state.phase === 'game_over' ? (
          // ScoreCardCanvas는 게임오버일 때만 마운트한다(플레이 중 매 프레임 레이아웃/메모리 비용을
          // 물지 않도록). offscreenCardHost는 opacity를 0으로 두지 않는다 — react-native-view-shot의
          // Android 구현(ViewShot.java captureViewImpl)은 조상 뷰를 거치지 않고 캡처 대상 View의
          // draw(canvas)를 직접 호출하므로 조상의 alpha가 이론상 캡처에 섞이지 않을 가능성이 높지만,
          // 그 보장은 네이티브 라이브러리 내부 구현에 기대는 것이라 버전업/아키텍처 변경에 취약하다.
          // left: -9999만으로도 사용자에게는 완전히 보이지 않으면서 alpha=1을 유지해 캡처 안전성을
          // 구현 세부사항에 의존하지 않고 확보할 수 있으므로 이 방식을 택한다.
          <View style={styles.offscreenCardHost} pointerEvents="none">
            <ScoreCardCanvas ref={scoreCardRef} score={state.score} bestCombo={state.bestCombo} />
          </View>
        ) : null}

        {state.phase === 'game_over' ? (
          <View style={styles.gameOverOverlay}>
            <View style={styles.gameOverCard}>
              <Text style={styles.gameOverTitle}>GAME OVER</Text>
              <Text style={styles.gameOverScore}>최종 점수 {state.score.toLocaleString('ko-KR')}</Text>
              {/* 도전 링크로 들어온 판은 그 도전 결과가 가장 중요한 정보이므로 우선 노출하고,
                  일반 판에서는 직전 최고 기록과의 거리를 보여준다. */}
              {challengeOutcome === null ? (
                <Text
                  style={[
                    styles.gameOverHighlight,
                    gameOverHighlight.kind === 'near_miss'
                      ? styles.gameOverHighlightNearMiss
                      : styles.gameOverHighlightRecord,
                  ]}
                >
                  {formatGameOverHighlight(gameOverHighlight)}
                </Text>
              ) : challengeOutcome.kind === 'success' ? (
                <Text style={[styles.challengeResultText, styles.challengeSuccess]}>
                  도전 성공! ({challengeOutcome.target.toLocaleString('ko-KR')}점 돌파)
                </Text>
              ) : (
                <Text style={[styles.challengeResultText, styles.challengeRetry]}>
                  조금만 더! (-{(challengeOutcome.target - state.score).toLocaleString('ko-KR')}점)
                </Text>
              )}
              {/* 재시작이 이 화면의 단일 주행동이므로 전체 폭 버튼 하나로 크게 둔다.
                  메인화면·공유는 그 아래 보조 줄로 내린다. */}
              <Pressable
                style={[styles.gameOverPrimaryButton, restartLoading ? styles.disabledActionButton : null]}
                disabled={restartLoading}
                onPress={onRestartRun ?? restart}
              >
                <Text style={styles.gameOverPrimaryButtonText}>
                  {restartLoading ? '준비 중...' : challengeOutcome !== null ? '다시 도전' : '바로 다시'}
                </Text>
              </Pressable>
              {/* 공유 두 갈래를 나란히 둔다. 텍스트는 붙여넣기가 자유롭고 대화창에 바로 펼쳐지며,
                  이미지는 결과 카드로서 시각적 임팩트가 크다. 쓰임이 달라 하나로 합치지 않는다. */}
              <View style={styles.gameOverButtonRow}>
                <Pressable
                  style={[
                    styles.gameOverActionButton,
                    styles.gameOverShareTextButton,
                    sharingText ? styles.disabledActionButton : null,
                  ]}
                  disabled={sharingText}
                  onPress={handleShareText}
                >
                  <Text style={styles.gameOverShareTextButtonText}>
                    {sharingText ? '준비 중...' : '텍스트 공유'}
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.gameOverActionButton,
                    styles.gameOverSecondaryButton,
                    sharing ? styles.disabledActionButton : null,
                  ]}
                  disabled={sharing}
                  onPress={handleShareResult}
                >
                  <Text style={styles.secondaryButtonText}>{sharing ? '준비 중...' : '이미지 공유'}</Text>
                </Pressable>
              </View>
              <Pressable style={styles.gameOverHomeButton} onPress={onGoHome}>
                <Text style={styles.gameOverHomeButtonText}>메인화면</Text>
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
    paddingTop: 4,
    paddingBottom: 4,
    gap: 3,
    alignItems: 'center',
  },
  pauseButtonUnderTitle: {
    marginTop: 1,
    width: 92,
    height: 26,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#1e2642',
    borderColor: '#53608b',
    borderWidth: 1,
  },
  pauseButtonUnderTitleText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  headerCard: {
    width: '100%',
    backgroundColor: '#141b35',
    borderColor: '#2f3a69',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingTop: 3,
    paddingBottom: 3,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  titleGroup: {
    flex: 1,
  },
  title: {
    color: '#f8f9ff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  guideText: {
    marginTop: 1,
    color: '#d3dcff',
    fontSize: 9,
    fontWeight: '700',
  },
  metricsCard: {
    width: '100%',
    backgroundColor: '#10162d',
    borderColor: '#2a355f',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricItem: {
    alignItems: 'center',
    minWidth: 56,
    flex: 1,
  },
  metricLabel: {
    color: '#98a3cc',
    fontWeight: '700',
    fontSize: 9,
  },
  metricValue: {
    marginTop: 1,
    color: '#ffffff',
    fontWeight: '900',
    fontSize: 13,
  },
  boardArea: {
    flex: 1,
    alignSelf: 'stretch',
    marginHorizontal: -8,
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 0,
    paddingBottom: 0,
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
  pausedBoardOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  pausedBoardOverlayDim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(7, 11, 24, 0.82)',
  },
  pausedBoardEffectImage: {
    position: 'absolute',
    width: 240,
    height: 292,
    opacity: 0.9,
  },
  pausedBoardEffectImageLeft: {
    transform: [{ translateX: -108 }, { rotate: '-14deg' }, { scale: 0.94 }],
    opacity: 0.7,
  },
  pausedBoardEffectImageRight: {
    transform: [{ translateX: 108 }, { rotate: '14deg' }, { scale: 0.94 }],
    opacity: 0.7,
  },
  pausedBoardBadge: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(14, 20, 43, 0.9)',
    borderWidth: 1,
    borderColor: '#7f86ff',
    alignItems: 'center',
    gap: 2,
  },
  pausedBoardBadgeTitle: {
    color: '#f7f8ff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  pausedBoardBadgeSub: {
    color: '#c3caf7',
    fontSize: 11,
    fontWeight: '700',
  },
  pausedBoardButtonRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  pausedBoardButton: {
    minWidth: 92,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  pausedBoardHomeButton: {
    backgroundColor: '#202946',
    borderColor: '#5c6b9c',
  },
  pausedBoardResumeButton: {
    backgroundColor: '#4d72f8',
    borderColor: '#92abff',
  },
  pausedBoardHomeButtonText: {
    color: '#dbe5ff',
    fontSize: 12,
    fontWeight: '800',
  },
  pausedBoardResumeButtonText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '900',
  },
  specialItemEffectOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 20,
    elevation: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  specialItemEffectImage: {
    width: 296,
    height: 360,
  },
  comboPopup: {
    position: 'absolute',
    minWidth: 122,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#ffd56a',
    backgroundColor: 'rgba(36, 21, 61, 0.9)',
    shadowColor: '#ff9ef1',
    shadowOpacity: 0.42,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    zIndex: 24,
  },
  comboPopupAccent: {
    position: 'absolute',
    top: -4,
    right: 10,
    width: 24,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#ff89db',
  },
  comboPopupTitle: {
    color: '#fff3b0',
    fontSize: 13,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  comboPopupValue: {
    marginTop: 2,
    color: '#ffffff',
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  gameOverButtonRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  gameOverActionButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
  },
  disabledActionButton: {
    opacity: 0.58,
  },
  // 재시작은 이 화면의 단일 주행동이라 전체 폭 + 큰 글씨로 시각적 무게를 몰아준다.
  gameOverPrimaryButton: {
    width: '100%',
    height: 56,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    backgroundColor: '#4d72f8',
    borderColor: '#92abff',
  },
  gameOverPrimaryButtonText: {
    color: '#ffffff',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  gameOverSecondaryButton: {
    backgroundColor: '#212948',
    borderColor: '#5c6b9c',
  },
  // 성장 루프의 핵심 행동이라 이미지 공유보다 눈에 띄게 둔다.
  gameOverShareTextButton: {
    backgroundColor: '#f4c64d',
    borderColor: '#ffd84d',
  },
  gameOverShareTextButtonText: {
    color: '#241a00',
    fontSize: 14,
    fontWeight: '900',
  },
  // 이 화면에서 가장 약한 행동. 눌러야 할 이유가 있는 사람만 찾도록 테두리 없이 둔다.
  gameOverHomeButton: {
    width: '100%',
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameOverHomeButtonText: {
    color: '#8ea0d0',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryButtonText: {
    color: '#dbe5ff',
    fontSize: 14,
    fontWeight: '800',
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
  // "최고 기록까지 N점"은 재시작을 만드는 핵심 문구라 최종 점수보다 크게 둔다.
  gameOverHighlight: {
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  gameOverHighlightNearMiss: {
    color: '#ffd84d',
  },
  gameOverHighlightRecord: {
    color: '#7ce7a8',
  },
  offscreenCardHost: {
    position: 'absolute',
    left: -9999,
    top: 0,
    width: SCORE_CARD_SIZE,
    height: SCORE_CARD_SIZE,
  },
  challengeResultText: {
    fontSize: 16,
    fontWeight: '900',
    textAlign: 'center',
  },
  challengeSuccess: {
    color: '#66e0a3',
  },
  challengeRetry: {
    color: '#ffb3b3',
  },
});
