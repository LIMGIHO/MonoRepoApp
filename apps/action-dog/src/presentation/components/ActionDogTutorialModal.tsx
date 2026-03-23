import React from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { BOARD_ROWS, LANE_COUNT } from '../../domain/gameConstants';
import { BoardCell, ClearedCell } from '../../domain/gameTypes';
import { GameBoard } from './GameBoard';
import { LaneCharacter } from './LaneCharacter';

type TutorialGesture =
  | { type: 'tap'; lane: 0 | 1 | 2; label: string }
  | { type: 'dragDown'; lane: 0 | 1 | 2; label: string };

type TutorialHighlightCell = {
  row: number;
  lane: 0 | 1 | 2;
  label?: string;
  variant?: 'match' | 'item' | 'effect';
};

type TutorialStep = {
  id: string;
  title: string;
  summary: string;
  detail: string;
  hint: string;
  board: BoardCell[][];
  boardAfterDelay?: BoardCell[][];
  clearDelayMs?: number;
  selectedLane: number | null;
  touchLane: number | null;
  characterLane: number | null;
  isTouching: boolean;
  clearedCells: ClearedCell[];
  scoreLabel: string;
  comboLabel: string;
  timeLabel: string;
  guideLabel: string;
  overlayLabel?: string;
  gesture?: TutorialGesture;
  highlightCells?: TutorialHighlightCell[];
};

interface ActionDogTutorialModalProps {
  visible: boolean;
  onClose: () => void;
}

const createBoard = (cells: Array<[number, number, BoardCell]>): BoardCell[][] => {
  const board: BoardCell[][] = Array.from({ length: BOARD_ROWS }, () =>
    Array.from({ length: LANE_COUNT }, () => null as BoardCell),
  );

  cells.forEach(([row, lane, color]) => {
    if (row < 0 || row >= BOARD_ROWS || lane < 0 || lane >= LANE_COUNT) {
      return;
    }
    board[row][lane] = color;
  });

  return board;
};

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'select',
    title: '1. 줄 선택',
    summary: '좌, 중, 우를 터치해 먼저 줄을 선택합니다.',
    detail:
      '터치한 줄의 맨 위 강아지가 활성화되고, 상단 강아지도 같은 방향으로 반응합니다. 한 번 누르면 선택 상태가 되고 다음 입력을 기다립니다.',
    hint: '첫 터치는 선택입니다.',
    board: createBoard([
      [0, 0, 'red'],
      [1, 0, 'blue'],
      [0, 1, 'yellow'],
      [0, 2, 'green'],
      [1, 2, 'orange'],
    ]),
    selectedLane: 0,
    touchLane: 0,
    characterLane: 0,
    isTouching: true,
    clearedCells: [],
    scoreLabel: '12,000',
    comboLabel: '1',
    timeLabel: '18s',
    guideLabel: '먼저 강아지가 있는 줄을 선택하세요.',
    overlayLabel: '왼쪽 줄 선택',
    gesture: { type: 'tap', lane: 0, label: '터치 위치' },
  },
  {
    id: 'move',
    title: '2. 다른 줄로 이동',
    summary: '선택 후 다른 줄을 누르면 강아지가 그 줄로 이동합니다.',
    detail:
      '첫 터치로 고른 줄에서 맨 위 강아지가 빠져나와, 두 번째로 누른 줄 맨 위에 올라갑니다. 가운데를 경유하거나 위험한 줄을 비우는 데 핵심입니다.',
    hint: '두 번째 터치는 이동입니다.',
    board: createBoard([
      [0, 0, 'blue'],
      [1, 0, 'red'],
      [0, 1, 'yellow'],
      [1, 1, 'yellow'],
      [0, 2, 'green'],
      [1, 2, 'orange'],
    ]),
    selectedLane: 0,
    touchLane: 2,
    characterLane: 2,
    isTouching: true,
    clearedCells: [],
    scoreLabel: '28,000',
    comboLabel: '2',
    timeLabel: '39s',
    guideLabel: '선택 후 다른 줄을 눌러 이동시키세요.',
    overlayLabel: '오른쪽 줄로 이동',
    gesture: { type: 'tap', lane: 2, label: '이동 위치' },
  },
  {
    id: 'match',
    title: '3. 같은 색 3개 제거',
    summary: '같은 색 강아지 3개가 세로로 쌓이면 즉시 사라집니다.',
    detail:
      '아래에서부터 같은 색이 3개 연속으로 연결되면 바로 제거됩니다. 이때 점수와 콤보가 같이 오르고, 빈 자리가 생기면 위 블록이 다시 내려옵니다.',
    hint: '세로 3개를 만드는 것이 기본 목표입니다.',
    board: createBoard([
      [0, 0, 'red'],
      [1, 0, 'blue'],
      [0, 1, 'blue'],
      [1, 1, 'yellow'],
      [2, 1, 'yellow'],
      [3, 1, 'yellow'],
      [0, 2, 'green'],
      [1, 2, 'orange'],
    ]),
    boardAfterDelay: createBoard([
      [0, 0, 'red'],
      [1, 0, 'blue'],
      [0, 1, 'blue'],
      [0, 2, 'green'],
      [1, 2, 'orange'],
    ]),
    clearDelayMs: 2_000,
    selectedLane: null,
    touchLane: null,
    characterLane: 1,
    isTouching: false,
    clearedCells: [
      { row: 1, lane: 1, color: 'yellow' },
      { row: 2, lane: 1, color: 'yellow' },
      { row: 3, lane: 1, color: 'yellow' },
    ],
    scoreLabel: '64,000',
    comboLabel: '3',
    timeLabel: '72s',
    guideLabel: '같은 색 3개가 완성되면 자동으로 제거됩니다.',
    overlayLabel: '노란 강아지 3개 완성',
    highlightCells: [
      { row: 1, lane: 1, label: '1' },
      { row: 2, lane: 1, label: '2' },
      { row: 3, lane: 1, label: '3' },
    ],
  },
  {
    id: 'drag',
    title: '4. 아래로 드래그',
    summary: '손가락을 위에서 아래로 드래그하면 새 줄이 빠르게 내려옵니다.',
    detail:
      '좋은 줄이 안 나오거나 흐름을 빨리 바꾸고 싶을 때 쓰는 조작입니다. 단순 탭이 아니라 아래 방향으로 쓸어내리는 입력입니다.',
    hint: '아래 드래그는 강제 하강입니다.',
    board: createBoard([
      [0, 0, 'red'],
      [1, 0, 'blue'],
      [0, 1, 'yellow'],
      [1, 1, 'green'],
      [2, 1, 'orange'],
      [0, 2, 'orange'],
      [1, 2, 'purple'],
    ]),
    selectedLane: 1,
    touchLane: 1,
    characterLane: 1,
    isTouching: true,
    clearedCells: [],
    scoreLabel: '105,000',
    comboLabel: '1',
    timeLabel: '106s',
    guideLabel: '아래로 길게 드래그하면 줄이 빨리 내려옵니다.',
    overlayLabel: '강제 하강',
    gesture: { type: 'dragDown', lane: 1, label: '아래로 드래그' },
  },
  {
    id: 'bomb',
    title: '5. 폭탄 아이템',
    summary: '폭탄 강아지는 블록을 직접 눌러 주변 3x3을 바로 터뜨립니다.',
    detail:
      '지금은 이동해서 쓰는 방식이 아니라 폭탄 블록 자체를 직접 눌러 즉시 발동합니다. 가운데에 있을수록 한 번에 더 많은 칸을 비울 수 있습니다.',
    hint: '폭탄 블록을 직접 눌러 즉시 터뜨립니다.',
    board: createBoard([
      [1, 0, 'red'],
      [2, 0, 'yellow'],
      [3, 0, 'green'],
      [1, 1, 'purple'],
      [2, 1, 'item_bomb'],
      [1, 2, 'blue'],
      [2, 2, 'yellow'],
      [3, 2, 'green'],
    ]),
    selectedLane: null,
    touchLane: null,
    characterLane: null,
    isTouching: false,
    clearedCells: [],
    scoreLabel: '182,000',
    comboLabel: '4',
    timeLabel: '130s',
    guideLabel: '폭탄은 주변을 넓게 정리합니다.',
    overlayLabel: '직접 터치 발동',
    highlightCells: [
      { row: 1, lane: 0, variant: 'effect' },
      { row: 1, lane: 1, variant: 'effect' },
      { row: 1, lane: 2, variant: 'effect' },
      { row: 2, lane: 0, variant: 'effect' },
      { row: 2, lane: 1, variant: 'item' },
      { row: 2, lane: 2, variant: 'effect' },
      { row: 3, lane: 0, variant: 'effect' },
      { row: 3, lane: 1, variant: 'effect' },
      { row: 3, lane: 2, variant: 'effect' },
    ],
  },
  {
    id: 'color-clear',
    title: '6. 랜덤색 전체 삭제',
    summary: '무지개 아이템을 직접 누르면 표시된 색 강아지가 전부 사라집니다.',
    detail:
      '아이템 안의 색이 계속 바뀌다가, 누른 순간 보이는 색이 타깃이 됩니다. 같은 색 블록이 많을수록 한 번에 크게 비우면서 연쇄 제거까지 이어질 수 있습니다.',
    hint: '색이 많이 깔린 순간에 눌러 크게 비우는 아이템입니다.',
    board: createBoard([
      [0, 0, 'yellow'],
      [1, 0, 'blue'],
      [2, 0, 'yellow'],
      [3, 0, 'green'],
      [0, 1, 'yellow'],
      [1, 1, 'item_color_clear'],
      [2, 1, 'orange'],
      [3, 1, 'yellow'],
      [0, 2, 'red'],
      [1, 2, 'yellow'],
      [2, 2, 'purple'],
    ]),
    selectedLane: null,
    touchLane: null,
    characterLane: null,
    isTouching: false,
    clearedCells: [],
    scoreLabel: '224,000',
    comboLabel: '5',
    timeLabel: '149s',
    guideLabel: '무지개 아이템은 현재 표시된 색 전체를 지웁니다.',
    overlayLabel: '노란색 전체 삭제 예시',
    highlightCells: [
      { row: 1, lane: 1, variant: 'item' },
      { row: 0, lane: 0, variant: 'effect' },
      { row: 2, lane: 0, variant: 'effect' },
      { row: 0, lane: 1, variant: 'effect' },
      { row: 3, lane: 1, variant: 'effect' },
      { row: 1, lane: 2, variant: 'effect' },
    ],
  },
  {
    id: 'time-stop',
    title: '7. 시간 멈춤',
    summary: '시계 아이템을 직접 누르면 잠깐 동안 새 줄이 내려오지 않습니다.',
    detail:
      '이동 경로를 급하게 정리해야 하거나 위험한 줄이 여러 개일 때 쓰는 생존용 아이템입니다. 시간은 짧지만 한숨 돌리고 정리할 시간을 벌 수 있습니다.',
    hint: '위기 순간에 눌러 시간을 버는 아이템입니다.',
    board: createBoard([
      [1, 0, 'red'],
      [2, 0, 'blue'],
      [3, 0, 'yellow'],
      [4, 0, 'green'],
      [5, 0, 'orange'],
      [1, 1, 'purple'],
      [2, 1, 'item_time_stop'],
      [3, 1, 'yellow'],
      [4, 1, 'white'],
      [1, 2, 'green'],
      [2, 2, 'orange'],
      [3, 2, 'purple'],
      [4, 2, 'red'],
    ]),
    selectedLane: null,
    touchLane: null,
    characterLane: null,
    isTouching: false,
    clearedCells: [],
    scoreLabel: '268,000',
    comboLabel: '3',
    timeLabel: '166s',
    guideLabel: '시계 아이템을 누르면 잠깐 동안 줄 생성이 멈춥니다.',
    overlayLabel: '짧은 생존 시간 확보',
    highlightCells: [
      { row: 2, lane: 1, variant: 'item' },
      { row: 4, lane: 0, variant: 'effect' },
      { row: 4, lane: 1, variant: 'effect' },
      { row: 4, lane: 2, variant: 'effect' },
      { row: 5, lane: 0, variant: 'effect' },
    ],
  },
  {
    id: 'danger',
    title: '8. 게임오버',
    summary: '어느 한 줄이 끝까지 차면 바로 게임오버입니다.',
    detail:
      '한 줄이라도 천장까지 닿으면 종료됩니다. 후반에는 속도가 빨라지므로, 위험한 줄은 아이템이나 이동으로 먼저 비우는 판단이 중요합니다.',
    hint: '위험선 근처의 줄을 먼저 정리하세요.',
    board: createBoard([
      [0, 0, 'red'],
      [1, 0, 'blue'],
      [2, 0, 'yellow'],
      [3, 0, 'green'],
      [4, 0, 'orange'],
      [5, 0, 'purple'],
      [6, 0, 'white'],
      [7, 0, 'red'],
      [8, 0, 'blue'],
      [9, 0, 'yellow'],
      [10, 0, 'green'],
      [11, 0, 'orange'],
      [0, 1, 'yellow'],
      [1, 1, 'green'],
      [0, 2, 'blue'],
      [1, 2, 'purple'],
    ]),
    selectedLane: null,
    touchLane: null,
    characterLane: null,
    isTouching: false,
    clearedCells: [],
    scoreLabel: '312,000',
    comboLabel: '2',
    timeLabel: '184s',
    guideLabel: '한 줄이라도 끝까지 차면 바로 종료됩니다.',
    overlayLabel: '위험한 줄 관리',
  },
];

const LANE_CENTER = ['16.8%', '50%', '80.6%'] as const;

function TutorialGestureOverlay({ gesture }: { gesture?: TutorialGesture }) {
  if (!gesture) {
    return null;
  }

  const left = LANE_CENTER[gesture.lane];
  const tapPulse = React.useRef(new Animated.Value(0)).current;
  const dragTranslate = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    tapPulse.setValue(0);
    dragTranslate.setValue(0);

    const animation =
      gesture.type === 'tap'
        ? Animated.loop(
            Animated.sequence([
              Animated.timing(tapPulse, {
                toValue: 1,
                duration: 440,
                useNativeDriver: true,
              }),
              Animated.timing(tapPulse, {
                toValue: 0,
                duration: 440,
                useNativeDriver: true,
              }),
            ]),
          )
        : Animated.loop(
            Animated.sequence([
              Animated.timing(dragTranslate, {
                toValue: 1,
                duration: 720,
                useNativeDriver: true,
              }),
              Animated.timing(dragTranslate, {
                toValue: 0,
                duration: 0,
                useNativeDriver: true,
              }),
            ]),
          );

    animation.start();
    return () => {
      animation.stop();
    };
  }, [dragTranslate, gesture.type, tapPulse]);

  const tapScale = tapPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.82, 1.18],
  });
  const tapOpacity = tapPulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.88, 0.18],
  });

  const dragY = dragTranslate.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 62],
  });

  if (gesture.type === 'tap') {
    return (
      <View pointerEvents="none" style={[styles.gestureOverlay, { left }]}>
        <View style={styles.tapDot} />
        <Animated.View style={[styles.tapRing, { opacity: tapOpacity, transform: [{ scale: tapScale }] }]} />
        <Text style={styles.gestureLabel}>{gesture.label}</Text>
      </View>
    );
  }

  return (
    <View pointerEvents="none" style={[styles.dragOverlay, { left }]}> 
      <Animated.Text style={[styles.dragArrow, { transform: [{ translateY: dragY }] }]}>↓</Animated.Text>
      <View style={styles.dragTrail} />
      <Text style={styles.gestureLabel}>{gesture.label}</Text>
    </View>
  );
}

export function ActionDogTutorialModal({ visible, onClose }: ActionDogTutorialModalProps) {
  const { height: windowHeight } = useWindowDimensions();
  const [stepIndex, setStepIndex] = React.useState(0);
  const step = TUTORIAL_STEPS[stepIndex] ?? TUTORIAL_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TUTORIAL_STEPS.length - 1;
  const [delayedCleared, setDelayedCleared] = React.useState(false);
  const compact = windowHeight < 940;
  const ultraCompact = windowHeight < 900;

  React.useEffect(() => {
    if (!visible) {
      setStepIndex(0);
    }
  }, [visible]);

  React.useEffect(() => {
    setDelayedCleared(false);
    if (!visible || !step.clearDelayMs || !step.boardAfterDelay) {
      return;
    }

    let isCancelled = false;
    let appearTimer: ReturnType<typeof setTimeout> | null = null;
    let resetTimer: ReturnType<typeof setTimeout> | null = null;

    const runLoop = () => {
      setDelayedCleared(false);

      appearTimer = setTimeout(() => {
        if (isCancelled) {
          return;
        }

        setDelayedCleared(true);

        resetTimer = setTimeout(() => {
          if (!isCancelled) {
            runLoop();
          }
        }, 1_150);
      }, step.clearDelayMs);
    };

    runLoop();

    return () => {
      isCancelled = true;
      if (appearTimer) {
        clearTimeout(appearTimer);
      }
      if (resetTimer) {
        clearTimeout(resetTimer);
      }
    };
  }, [step.boardAfterDelay, step.clearDelayMs, step.id, visible]);

  const displayedBoard = delayedCleared && step.boardAfterDelay ? step.boardAfterDelay : step.board;
  const displayedClearedCells = delayedCleared ? step.clearedCells : [];

  return (
    <Modal animationType="fade" transparent visible={visible} onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.sheet, compact && styles.sheetCompact, ultraCompact && styles.sheetUltraCompact]}>
          <View style={styles.topBar}>
            <Text style={styles.topBarLabel}>튜토리얼</Text>
            <Pressable style={styles.closeButton} onPress={onClose}>
              <Text style={styles.closeButtonText}>닫기</Text>
            </Pressable>
          </View>

          <View
            style={[
              styles.progressRow,
              compact && styles.progressRowCompact,
              ultraCompact && styles.progressRowUltraCompact,
            ]}
          >
            {TUTORIAL_STEPS.map((item, index) => (
              <View key={item.id} style={[styles.progressDot, index === stepIndex && styles.progressDotActive]} />
            ))}
          </View>

          <View style={[styles.content, compact && styles.contentCompact, ultraCompact && styles.contentUltraCompact]}>
            <View style={[styles.gameFrame, compact && styles.gameFrameCompact]}>
              <View style={[styles.headerCard, compact && styles.headerCardCompact, ultraCompact && styles.headerCardUltraCompact]}>
                <View style={styles.titleGroup}>
                  <Text style={[styles.gameTitle, compact && styles.gameTitleCompact, ultraCompact && styles.gameTitleUltraCompact]}>ACTION DOG</Text>
                  <View style={[styles.pauseButtonStub, compact && styles.pauseButtonStubCompact, ultraCompact && styles.pauseButtonStubUltraCompact]}>
                    <Text style={styles.pauseButtonStubText}>튜토리얼</Text>
                  </View>
                  <Text style={[styles.guideText, compact && styles.guideTextCompact, ultraCompact && styles.guideTextUltraCompact]}>{step.guideLabel}</Text>
                </View>
                <LaneCharacter lane={step.characterLane} isTouching={step.isTouching} />
              </View>

              <View style={[styles.metricsCard, compact && styles.metricsCardCompact, ultraCompact && styles.metricsCardUltraCompact]}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>SCORE</Text>
                  <Text style={[styles.metricValue, compact && styles.metricValueCompact, ultraCompact && styles.metricValueUltraCompact]}>{step.scoreLabel}</Text>
                </View>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>COMBO</Text>
                  <Text style={[styles.metricValue, compact && styles.metricValueCompact, ultraCompact && styles.metricValueUltraCompact]}>{step.comboLabel}</Text>
                </View>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLabel}>TIME</Text>
                  <Text style={[styles.metricValue, compact && styles.metricValueCompact, ultraCompact && styles.metricValueUltraCompact]}>{step.timeLabel}</Text>
                </View>
              </View>

              <View style={[styles.boardArea, compact && styles.boardAreaCompact, ultraCompact && styles.boardAreaUltraCompact]}>
                <GameBoard
                  board={displayedBoard}
                  selectedLane={step.selectedLane}
                  touchLane={step.touchLane}
                  clearedCells={displayedClearedCells}
                  allowDownscale
                  tutorialHighlights={delayedCleared ? [] : step.highlightCells}
                />
                <View pointerEvents="none" style={styles.touchGuideOverlay}>
                  <View style={styles.touchGuideLine} />
                  <View style={styles.touchGuideLine} />
                </View>
                <TutorialGestureOverlay gesture={step.gesture} />
                {step.overlayLabel ? (
                  <View pointerEvents="none" style={styles.overlayBadge}>
                    <Text style={styles.overlayBadgeText}>{step.overlayLabel}</Text>
                  </View>
                ) : null}
              </View>
            </View>

            <View style={[styles.infoCard, compact && styles.infoCardCompact, ultraCompact && styles.infoCardUltraCompact]}>
              <Text style={[styles.stepTitle, compact && styles.stepTitleCompact, ultraCompact && styles.stepTitleUltraCompact]}>{step.title}</Text>
              <Text style={[styles.stepSummary, compact && styles.stepSummaryCompact, ultraCompact && styles.stepSummaryUltraCompact]}>{step.summary}</Text>
              <Text style={[styles.stepDetail, compact && styles.stepDetailCompact, ultraCompact && styles.stepDetailUltraCompact]}>{step.detail}</Text>
              <Text style={[styles.stepHint, compact && styles.stepHintCompact, ultraCompact && styles.stepHintUltraCompact]}>{step.hint}</Text>
            </View>
          </View>

          <View style={[styles.footerRow, compact && styles.footerRowCompact, ultraCompact && styles.footerRowUltraCompact]}>
            <Pressable style={[styles.navButton, compact && styles.navButtonCompact, ultraCompact && styles.navButtonUltraCompact, isFirst && styles.navButtonDisabled]} disabled={isFirst} onPress={() => setStepIndex((prev) => prev - 1)}>
              <Text style={styles.navButtonText}>이전</Text>
            </Pressable>
            <Text style={styles.stepCounter}>{stepIndex + 1} / {TUTORIAL_STEPS.length}</Text>
            {isLast ? (
              <Pressable style={[styles.navButton, compact && styles.navButtonCompact, ultraCompact && styles.navButtonUltraCompact, styles.navButtonPrimary]} onPress={onClose}>
                <Text style={[styles.navButtonText, styles.navButtonPrimaryText]}>시작하기</Text>
              </Pressable>
            ) : (
              <Pressable style={[styles.navButton, compact && styles.navButtonCompact, ultraCompact && styles.navButtonUltraCompact, styles.navButtonPrimary]} onPress={() => setStepIndex((prev) => prev + 1)}>
                <Text style={[styles.navButtonText, styles.navButtonPrimaryText]}>다음</Text>
              </Pressable>
            )}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(5, 8, 18, 0.82)',
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  sheet: {
    flex: 1,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#32416f',
    backgroundColor: '#0b0f1f',
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 14,
  },
  sheetCompact: {
    paddingTop: 12,
    paddingBottom: 10,
  },
  sheetUltraCompact: {
    paddingTop: 8,
    paddingBottom: 6,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  topBarLabel: {
    color: '#f4f7ff',
    fontSize: 20,
    fontWeight: '900',
  },
  closeButton: {
    minWidth: 56,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#44568f',
    backgroundColor: '#17203d',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeButtonText: {
    color: '#d8e1ff',
    fontSize: 12,
    fontWeight: '800',
  },
  progressRow: {
    marginTop: 12,
    marginBottom: 10,
    flexDirection: 'row',
    gap: 5,
  },
  progressDot: {
    flex: 1,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#273458',
  },
  progressDotActive: {
    backgroundColor: '#79a6ff',
  },
  progressRowCompact: {
    marginTop: 10,
    marginBottom: 8,
  },
  progressRowUltraCompact: {
    marginTop: 6,
    marginBottom: 4,
  },
  content: {
    flex: 1,
    gap: 8,
    minHeight: 0,
  },
  contentCompact: {
    gap: 6,
  },
  contentUltraCompact: {
    gap: 3,
  },
  gameFrame: {
    flex: 1,
    gap: 4,
    minHeight: 0,
  },
  gameFrameCompact: {
    gap: 3,
  },
  headerCard: {
    width: '100%',
    backgroundColor: '#141b35',
    borderColor: '#2f3a69',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingTop: 4,
    paddingBottom: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  headerCardCompact: {
    paddingHorizontal: 9,
    paddingTop: 3,
    paddingBottom: 3,
    gap: 4,
  },
  headerCardUltraCompact: {
    paddingHorizontal: 8,
    paddingTop: 1,
    paddingBottom: 1,
  },
  titleGroup: {
    flex: 1,
  },
  gameTitle: {
    color: '#f8f9ff',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  gameTitleCompact: {
    fontSize: 14,
  },
  gameTitleUltraCompact: {
    fontSize: 13,
  },
  pauseButtonStub: {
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
  pauseButtonStubCompact: {
    marginTop: 0,
    width: 84,
    height: 22,
  },
  pauseButtonStubUltraCompact: {
    width: 72,
    height: 18,
  },
  pauseButtonStubText: {
    color: '#ffffff',
    fontSize: 10,
    fontWeight: '800',
  },
  guideText: {
    marginTop: 1,
    color: '#d3dcff',
    fontSize: 9,
    fontWeight: '700',
  },
  guideTextCompact: {
    fontSize: 8,
  },
  guideTextUltraCompact: {
    fontSize: 7,
  },
  metricsCard: {
    width: '100%',
    backgroundColor: '#10162d',
    borderColor: '#2a355f',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 5,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricsCardCompact: {
    paddingHorizontal: 7,
    paddingVertical: 4,
  },
  metricsCardUltraCompact: {
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  metricItem: {
    alignItems: 'center',
    minWidth: 84,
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
    fontSize: 15,
  },
  metricValueCompact: {
    fontSize: 13,
  },
  metricValueUltraCompact: {
    fontSize: 11,
  },
  boardArea: {
    flex: 1,
    minHeight: 0,
    borderRadius: 14,
    backgroundColor: '#0b0f1f',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  boardAreaCompact: {
    paddingVertical: 4,
  },
  boardAreaUltraCompact: {
    maxHeight: 236,
    paddingVertical: 0,
  },
  touchGuideOverlay: {
    ...StyleSheet.absoluteFillObject,
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    alignItems: 'stretch',
  },
  touchGuideLine: {
    width: 1,
    marginVertical: 14,
    backgroundColor: 'rgba(163, 184, 255, 0.18)',
  },
  overlayBadge: {
    position: 'absolute',
    top: 10,
    left: 10,
    borderRadius: 999,
    backgroundColor: 'rgba(33, 51, 96, 0.94)',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  overlayBadgeText: {
    color: '#f2f6ff',
    fontSize: 11,
    fontWeight: '900',
  },
  gestureOverlay: {
    position: 'absolute',
    top: 168,
    marginLeft: -28,
    alignItems: 'center',
    gap: 2,
  },
  tapDot: {
    width: 14,
    height: 14,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    borderWidth: 2,
    borderColor: '#6f88ff',
  },
  tapRing: {
    position: 'absolute',
    top: -17,
    width: 56,
    height: 56,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'rgba(126, 171, 255, 0.88)',
  },
  dragOverlay: {
    position: 'absolute',
    top: 92,
    marginLeft: -18,
    alignItems: 'center',
    gap: 2,
  },
  dragArrow: {
    color: '#9dc4ff',
    fontSize: 40,
    fontWeight: '900',
  },
  dragTrail: {
    width: 4,
    height: 88,
    borderRadius: 999,
    backgroundColor: 'rgba(126, 171, 255, 0.55)',
  },
  gestureLabel: {
    borderRadius: 999,
    backgroundColor: 'rgba(10, 15, 30, 0.85)',
    color: '#f2f6ff',
    fontSize: 10,
    fontWeight: '900',
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  infoCard: {
    flexShrink: 0,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#2f3c68',
    backgroundColor: '#131b35',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 4,
  },
  infoCardCompact: {
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 3,
  },
  infoCardUltraCompact: {
    paddingHorizontal: 8,
    paddingVertical: 5,
    gap: 2,
  },
  stepTitle: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '900',
  },
  stepTitleCompact: {
    fontSize: 15,
  },
  stepTitleUltraCompact: {
    fontSize: 13,
  },
  stepSummary: {
    color: '#dfe7ff',
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 18,
  },
  stepSummaryCompact: {
    fontSize: 12,
    lineHeight: 16,
  },
  stepSummaryUltraCompact: {
    fontSize: 10,
    lineHeight: 12,
  },
  stepDetail: {
    color: '#a7b5de',
    fontSize: 11,
    fontWeight: '600',
    lineHeight: 15,
  },
  stepDetailCompact: {
    fontSize: 10,
    lineHeight: 14,
  },
  stepDetailUltraCompact: {
    fontSize: 8,
    lineHeight: 11,
  },
  stepHint: {
    marginTop: 2,
    color: '#7fe7ba',
    fontSize: 11,
    fontWeight: '800',
  },
  stepHintCompact: {
    fontSize: 10,
  },
  stepHintUltraCompact: {
    fontSize: 8,
  },
  footerRow: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  footerRowCompact: {
    marginTop: 6,
  },
  footerRowUltraCompact: {
    marginTop: 2,
  },
  navButton: {
    minWidth: 84,
    height: 42,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#405288',
    backgroundColor: '#192246',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  navButtonCompact: {
    minWidth: 76,
    height: 38,
  },
  navButtonUltraCompact: {
    minWidth: 66,
    height: 32,
  },
  navButtonDisabled: {
    opacity: 0.4,
  },
  navButtonPrimary: {
    backgroundColor: '#4d72f8',
    borderColor: '#89a8ff',
  },
  navButtonText: {
    color: '#dce5ff',
    fontSize: 13,
    fontWeight: '800',
  },
  navButtonPrimaryText: {
    color: '#ffffff',
  },
  stepCounter: {
    color: '#9eb0df',
    fontSize: 12,
    fontWeight: '800',
  },
});
