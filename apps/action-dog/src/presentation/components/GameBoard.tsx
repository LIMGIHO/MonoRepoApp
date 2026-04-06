import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';

import {
  BLOCK_ACCENT_HEX,
  BLOCK_BORDER_HEX,
  BLOCK_COLOR_HEX,
  BOARD_ROWS,
  LANE_COUNT,
} from '../../domain/gameConstants';
import { getColorClearTargetColor } from '../../domain/itemRules';
import { BlockColor, BoardCell, ClearedCell, NormalBlockColor } from '../../domain/gameTypes';

interface GameBoardProps {
  board: BoardCell[][];
  selectedLane: number | null;
  touchLane: number | null;
  clearedCells: ClearedCell[];
  elapsedMs?: number;
  score?: number;
  onActivateItem?: (row: number, lane: number) => void;
  allowDownscale?: boolean;
  tutorialHighlights?: Array<{
    row: number;
    lane: number;
    label?: string;
    variant?: 'match' | 'item' | 'effect';
  }>;
}

type MatchInfo = {
  cells: Set<string>;
  countByLane: number[];
  topRowByLane: number[];
  roleByCell: Map<string, 'top' | 'middle' | 'bottom'>;
};

type ClearBurst = {
  id: number;
  row: number;
  lane: number;
  color: BlockColor;
  effect?: ClearedCell['effect'];
  sequence?: number;
  progress: Animated.Value;
};

const BOARD_PADDING = 6;
const CELL_GAP = 4;
const CELL_WIDTH = 78;
const CELL_HEIGHT = 32;
const BOARD_WIDTH = BOARD_PADDING * 2 + CELL_WIDTH * LANE_COUNT + CELL_GAP * (LANE_COUNT - 1);
const BOARD_HEIGHT = BOARD_PADDING * 2 + CELL_HEIGHT * BOARD_ROWS + CELL_GAP * (BOARD_ROWS - 1);
const DOG_BLOCK_IMAGES: Record<NormalBlockColor, ReturnType<typeof require>> = {
  red: require('../../../assets/blocks/red.png'),
  blue: require('../../../assets/blocks/blue.png'),
  yellow: require('../../../assets/blocks/yellow.png'),
  green: require('../../../assets/blocks/green.png'),
  orange: require('../../../assets/blocks/orange.png'),
  purple: require('../../../assets/blocks/purple.png'),
  white: require('../../../assets/blocks/white.png'),
};
const SPECIAL_BLOCK_IMAGES = {
  item_bomb: require('../../../assets/blocks/bomb.png'),
  item_time_stop: require('../../../assets/blocks/time_stop_block_439x200.png'),
  item_color_clear: require('../../../assets/blocks/random_block_color_delete_439x200.png'),
  item_board_clear: require('../../../assets/effects/item_board_clear.png'),
} as const;

const getBottomRows = (board: BoardCell[][]): number[] => {
  const result: number[] = new Array(LANE_COUNT).fill(-1);

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    for (let row = BOARD_ROWS - 1; row >= 0; row -= 1) {
      if (board[row]?.[lane] !== null) {
        result[lane] = row;
        break;
      }
    }
  }

  return result;
};

const isItemBlock = (
  color: BlockColor,
): color is 'item_bomb' | 'item_col_clear' | 'item_row_clear' | 'item_color_clear' | 'item_time_stop' | 'item_board_clear' =>
  color === 'item_bomb' ||
  color === 'item_col_clear' ||
  color === 'item_row_clear' ||
  color === 'item_color_clear' ||
  color === 'item_time_stop' ||
  color === 'item_board_clear';

const getMatchInfo = (board: BoardCell[][], bottomRows: number[]): MatchInfo => {
  const cells = new Set<string>();
  const countByLane = new Array(LANE_COUNT).fill(0);
  const topRowByLane = new Array(LANE_COUNT).fill(-1);
  const roleByCell = new Map<string, 'top' | 'middle' | 'bottom'>();

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    const bottomRow = bottomRows[lane];
    if (bottomRow < 0) {
      continue;
    }

    const color = board[bottomRow]?.[lane];
    if (!color || isItemBlock(color)) {
      continue;
    }

    const rows: number[] = [];
    for (let row = bottomRow; row >= 0; row -= 1) {
      if (board[row]?.[lane] !== color) {
        break;
      }
      rows.push(row);
    }

    if (rows.length < 3) {
      continue;
    }

    countByLane[lane] = rows.length;
    topRowByLane[lane] = rows[rows.length - 1] ?? -1;

    rows.forEach((row, index) => {
      const key = `${row}-${lane}`;
      cells.add(key);
      const role = index === 0 ? 'bottom' : index === rows.length - 1 ? 'top' : 'middle';
      roleByCell.set(key, role);
    });
  }

  return { cells, countByLane, topRowByLane, roleByCell };
};

const NormalDogSprite = ({ color }: { color: NormalBlockColor }) => {
  return (
    <View pointerEvents="none" style={styles.spriteClip}>
      <Image
        source={DOG_BLOCK_IMAGES[color]}
        resizeMode="cover"
        style={styles.dogBlockImage}
      />
    </View>
  );
};

const SpecialBlockSprite = ({
  color,
}: {
  color: 'item_bomb' | 'item_time_stop' | 'item_color_clear' | 'item_board_clear';
}) => {
  return (
    <View pointerEvents="none" style={styles.spriteClip}>
      <Image
        source={SPECIAL_BLOCK_IMAGES[color]}
        resizeMode="contain"
        style={[
          styles.specialBlockImage,
          color === 'item_bomb'
            ? styles.specialBombBlockImage
            : color === 'item_time_stop'
              ? styles.specialTimeStopBlockImage
              : color === 'item_color_clear'
                ? styles.specialColorClearBlockImage
                : styles.specialBoardClearBlockImage,
        ]}
      />
    </View>
  );
};

const renderItemGlyph = (color: BlockColor) => {
  if (color === 'item_bomb' || color === 'item_time_stop' || color === 'item_color_clear' || color === 'item_board_clear') {
    return null;
  }

  if (color === 'item_col_clear') {
    return (
      <View pointerEvents="none" style={styles.itemGlyphWrap}>
        <View style={[styles.itemPlate, styles.itemColumnPlate]} />
        <View style={styles.itemBeamColumn}>
          <View style={styles.itemBeamCoreVertical} />
          <View style={[styles.itemBeamCap, styles.itemBeamCapTop]} />
          <View style={[styles.itemBeamCap, styles.itemBeamCapBottom]} />
        </View>
      </View>
    );
  }

  if (color === 'item_row_clear') {
    return (
      <View pointerEvents="none" style={styles.itemGlyphWrap}>
        <View style={[styles.itemPlate, styles.itemRowPlate]} />
        <View style={styles.itemBeamRow}>
          <View style={styles.itemBeamCoreHorizontal} />
          <View style={[styles.itemBeamSideCap, styles.itemBeamSideCapLeft]} />
          <View style={[styles.itemBeamSideCap, styles.itemBeamSideCapRight]} />
        </View>
      </View>
    );
  }

  return null;
};

const BrickCell = ({
  color,
  isSelected,
  isTouching,
  isMatchReady,
  stackRole,
  itemPreviewColor,
}: {
  color: BlockColor;
  isSelected: boolean;
  isTouching: boolean;
  isMatchReady: boolean;
  stackRole: 'top' | 'middle' | 'bottom' | null;
  itemPreviewColor?: NormalBlockColor;
}) => {
  const borderColor = BLOCK_BORDER_HEX[color];
  const isItem = isItemBlock(color);
  const accentColor = BLOCK_ACCENT_HEX[color];
  const showTouchFx = isTouching;
  const showReadyFx = isSelected && !isTouching;
  const showSurprisedFace = isMatchReady;

  return (
    <View
      style={[
        styles.brickShell,
        isMatchReady && styles.brickShellMatch,
        showTouchFx && styles.brickShellTouch,
      ]}
    >
        <View
          style={[
            styles.brick,
            {
              backgroundColor: isItem ? 'transparent' : '#f7f1e4',
              borderColor: isItem ? '#7ab0ff' : borderColor,
            },
          ]}
        >
        {!isItem ? <View style={[styles.brickTop, { backgroundColor: accentColor }]} /> : null}
        {!isItem ? (
          <>
            <NormalDogSprite color={color} />
            <View style={[styles.foreheadGlow, { backgroundColor: accentColor, opacity: 0.18 }]} />
            {showSurprisedFace ? (
              <View pointerEvents="none" style={styles.surpriseBubble}>
                <Text style={styles.surpriseBubbleText}>!</Text>
              </View>
            ) : null}
          </>
        ) : null}
        {isItem &&
        (color === 'item_bomb' || color === 'item_time_stop' || color === 'item_color_clear' || color === 'item_board_clear') ? (
          <SpecialBlockSprite color={color} />
        ) : null}

        {isItem ? renderItemGlyph(color) : null}
        {showReadyFx ? (
          <View pointerEvents="none" style={styles.readyBadge}>
            <Text style={styles.readyBadgeText}>READY</Text>
          </View>
        ) : null}
        {isMatchReady ? (
          <View pointerEvents="none" style={styles.matchBadge}>
            <Text style={styles.matchBadgeText}>{stackRole === 'top' ? '3+' : 'OK'}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
};

export function GameBoard({
  board,
  selectedLane,
  touchLane,
  clearedCells,
  elapsedMs = 0,
  score = 0,
  onActivateItem,
  allowDownscale = false,
  tutorialHighlights = [],
}: GameBoardProps) {
  const colorClearPreviewColor = getColorClearTargetColor(score, elapsedMs);
  const colorClearPulse = 0.86 + ((Math.sin(elapsedMs / 110) + 1) / 2) * 0.28;
  const bottomRows = useMemo(() => getBottomRows(board), [board]);
  const matchInfo = useMemo(() => getMatchInfo(board, bottomRows), [board, bottomRows]);
  const [wrapperSize, setWrapperSize] = useState({ width: BOARD_WIDTH, height: BOARD_HEIGHT });
  const [clearBursts, setClearBursts] = useState<ClearBurst[]>([]);
  const clearBurstIdRef = useRef(0);
  const fittedScale = Math.min(wrapperSize.width / BOARD_WIDTH, wrapperSize.height / BOARD_HEIGHT);
  const scale = allowDownscale ? Math.min(1, fittedScale) : Math.max(1, fittedScale);

  useEffect(() => {
    if (clearedCells.length === 0) {
      return;
    }

    const bursts = clearedCells.map((cell) => ({
      id: clearBurstIdRef.current++,
      row: cell.row,
      lane: cell.lane,
      color: cell.color,
      effect: cell.effect,
      sequence: cell.sequence,
      progress: new Animated.Value(0),
    }));

    setClearBursts((prev) => [...prev, ...bursts]);

    bursts.forEach((burst) => {
      const isColorClearTarget = burst.effect === 'color_clear_target';
      const startDelay = isColorClearTarget ? (burst.sequence ?? 0) * 75 : 0;
      const animation = isColorClearTarget
        ? Animated.sequence([
            Animated.delay(startDelay),
            Animated.timing(burst.progress, {
              toValue: 0.38,
              duration: 180,
              useNativeDriver: true,
            }),
            Animated.timing(burst.progress, {
              toValue: 1,
              duration: 230,
              useNativeDriver: true,
            }),
          ])
        : Animated.sequence([
            Animated.delay(startDelay),
            Animated.timing(burst.progress, {
              toValue: 1,
              duration: burst.effect === 'color_clear_source' ? 360 : 280,
              useNativeDriver: true,
            }),
          ]);

      animation.start(() => {
        setClearBursts((prev) => prev.filter((item) => item.id !== burst.id));
      });
    });
  }, [clearedCells]);

  const handleLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setWrapperSize({ width, height });
  };

  return (
    <View style={styles.wrapper} onLayout={handleLayout}>
      <View style={[styles.board, { transform: [{ scale }] }]}> 
        {selectedLane !== null ? (
          <View
            pointerEvents="none"
            style={[
              styles.selectedLaneGuide,
              {
                left: BOARD_PADDING + selectedLane * (CELL_WIDTH + CELL_GAP),
                width: CELL_WIDTH,
              },
            ]}
          />
        ) : null}

        {Array.from({ length: BOARD_ROWS }).map((_, rowIndex) => (
          <View key={`row-${rowIndex}`} style={styles.row}>
            {Array.from({ length: LANE_COUNT }).map((_, lane) => {
              const color = board[rowIndex]?.[lane] ?? null;
              const isBottom = bottomRows[lane] === rowIndex;
              const isSelected = selectedLane === lane && isBottom;
              const isTouching = touchLane === lane && isBottom;
              const key = `${rowIndex}-${lane}`;
              const isMatchReady = matchInfo.cells.has(key);
              const stackRole = matchInfo.roleByCell.get(key) ?? null;

              return (
                <View
                  key={`cell-${rowIndex}-${lane}`}
                  style={[
                    styles.cell,
                    !color && styles.emptyCell,
                    isMatchReady && styles.matchCell,
                    isTouching && styles.touchCell,
                  ]}
                >
                  {isMatchReady ? <View pointerEvents="none" style={styles.matchCellGlow} /> : null}
                  {color ? (
                    <BrickCell
                      color={color}
                      isSelected={isSelected}
                      isTouching={isTouching}
                      isMatchReady={isMatchReady}
                      stackRole={stackRole}
                      itemPreviewColor={color === 'item_color_clear' ? colorClearPreviewColor : undefined}
                    />
                  ) : null}
                  {onActivateItem &&
                  (color === 'item_bomb' || color === 'item_color_clear' || color === 'item_time_stop' || color === 'item_board_clear') ? (
                    <Pressable
                      style={[
                        styles.activeItemTapOverlay,
                        color === 'item_bomb' && styles.activeBombOverlay,
                        color === 'item_color_clear' && {
                          borderColor: BLOCK_BORDER_HEX[colorClearPreviewColor],
                          shadowColor: BLOCK_ACCENT_HEX[colorClearPreviewColor],
                          opacity: colorClearPulse,
                          transform: [{ scale: colorClearPulse > 1 ? 1.03 : 1 }],
                        },
                        color === 'item_time_stop' && styles.activeTimeStopOverlay,
                        color === 'item_board_clear' && styles.activeBoardClearOverlay,
                      ]}
                      onPress={() => onActivateItem(rowIndex, lane)}
                    />
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}

        {clearBursts.map((burst) => {
          const left = BOARD_PADDING + burst.lane * (CELL_WIDTH + CELL_GAP) + 3;
          const top = BOARD_PADDING + burst.row * (CELL_HEIGHT + CELL_GAP) + 2;
          const isColorClearTarget = burst.effect === 'color_clear_target';
          const isColorClearSource = burst.effect === 'color_clear_source';
          const opacity = burst.progress.interpolate({
            inputRange: [0, 0.25, 0.7, 1],
            outputRange: [isColorClearTarget ? 0.08 : 0.2, 0.98, 0.7, 0],
          });
          const scaleValue = burst.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [isColorClearTarget ? 0.92 : 0.72, isColorClearTarget ? 1.48 : 1.36],
          });
          const ringScale = burst.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [isColorClearTarget ? 0.72 : 0.4, isColorClearTarget ? 1.32 : 1.18],
          });
          const particleDrift = burst.progress.interpolate({
            inputRange: [0, 1],
            outputRange: [0, 12],
          });
          const targetFocusOpacity = burst.progress.interpolate({
            inputRange: [0, 0.18, 0.38, 0.7, 1],
            outputRange: [0.24, 0.82, 1, 0.42, 0],
          });
          const targetFocusScale = burst.progress.interpolate({
            inputRange: [0, 0.38, 1],
            outputRange: [0.88, 1.04, 1.28],
          });
          const sourceGlowOpacity = burst.progress.interpolate({
            inputRange: [0, 0.25, 1],
            outputRange: [0.25, 0.95, 0],
          });

          return (
            <Animated.View
              key={`clear-burst-${burst.id}`}
              pointerEvents="none"
              style={[
                styles.clearBurst,
                {
                  top,
                  left,
                  borderColor: BLOCK_BORDER_HEX[burst.color],
                  backgroundColor: 'rgba(255,255,255,0.12)',
                  opacity,
                  transform: [{ scale: scaleValue }],
                },
              ]}
            >
              {isColorClearTarget ? (
                <Animated.View
                  style={[
                    styles.clearBurstTargetFocus,
                    {
                      borderColor: BLOCK_ACCENT_HEX[burst.color],
                      opacity: targetFocusOpacity,
                      transform: [{ scale: targetFocusScale }],
                    },
                  ]}
                >
                  <View style={[styles.clearBurstTargetCore, { backgroundColor: BLOCK_COLOR_HEX[burst.color] }]} />
                </Animated.View>
              ) : null}
              {isColorClearSource ? (
                <Animated.View
                  style={[
                    styles.clearBurstSourceGlow,
                    {
                      borderColor: BLOCK_ACCENT_HEX[burst.color],
                      opacity: sourceGlowOpacity,
                    },
                  ]}
                />
              ) : null}
              <Animated.View
                style={[
                  styles.clearBurstRing,
                  {
                    borderColor: BLOCK_ACCENT_HEX[burst.color],
                    transform: [{ scale: ringScale }],
                  },
                ]}
              />
              <View style={[styles.clearBurstCore, { backgroundColor: BLOCK_COLOR_HEX[burst.color] }]} />
              <View style={[styles.clearBurstFlash, { backgroundColor: BLOCK_ACCENT_HEX[burst.color] }]} />
              <Animated.View
                style={[
                  styles.clearBurstSpark,
                  styles.clearBurstSparkLeft,
                  { backgroundColor: '#fff8d9', transform: [{ translateX: particleDrift }, { translateY: -4 }] },
                ]}
              />
              <Animated.View
                style={[
                  styles.clearBurstSpark,
                  styles.clearBurstSparkRight,
                  { backgroundColor: '#fff8d9', transform: [{ translateX: Animated.multiply(particleDrift, -1) }, { translateY: -2 }] },
                ]}
              />
              <Animated.View
                style={[
                  styles.clearBurstSpark,
                  styles.clearBurstSparkTop,
                  { backgroundColor: '#fff2b3', transform: [{ translateY: Animated.multiply(particleDrift, -0.7) }] },
                ]}
              />
              <Animated.View
                style={[
                  styles.clearBurstPaw,
                  styles.clearBurstPawLeft,
                  { opacity, transform: [{ translateY: Animated.multiply(particleDrift, -0.45) }, { rotate: '-18deg' }] },
                ]}
              >
                <View style={styles.clearBurstPawPad} />
                <View style={[styles.clearBurstToe, styles.clearBurstToeA]} />
                <View style={[styles.clearBurstToe, styles.clearBurstToeB]} />
                <View style={[styles.clearBurstToe, styles.clearBurstToeC]} />
              </Animated.View>
              <Animated.View
                style={[
                  styles.clearBurstPaw,
                  styles.clearBurstPawRight,
                  { opacity, transform: [{ translateY: Animated.multiply(particleDrift, -0.3) }, { rotate: '16deg' }] },
                ]}
              >
                <View style={styles.clearBurstPawPad} />
                <View style={[styles.clearBurstToe, styles.clearBurstToeA]} />
                <View style={[styles.clearBurstToe, styles.clearBurstToeB]} />
                <View style={[styles.clearBurstToe, styles.clearBurstToeC]} />
              </Animated.View>
            </Animated.View>
          );
        })}

        {tutorialHighlights.map((highlight) => {
          const left = BOARD_PADDING + highlight.lane * (CELL_WIDTH + CELL_GAP) + 6;
          const top = BOARD_PADDING + highlight.row * (CELL_HEIGHT + CELL_GAP) + 1;

          return (
            <View
              key={`tutorial-highlight-${highlight.row}-${highlight.lane}-${highlight.variant ?? 'match'}`}
              pointerEvents="none"
              style={[
                styles.tutorialHighlight,
                highlight.variant === 'item' && styles.tutorialItemHighlight,
                highlight.variant === 'effect' && styles.tutorialEffectHighlight,
                { left, top },
              ]}
            >
              <View style={styles.tutorialHighlightInner}>
                {highlight.label ? <Text style={styles.tutorialHighlightLabel}>{highlight.label}</Text> : null}
              </View>
            </View>
          );
        })}

        {matchInfo.countByLane.map((count, lane) => {
          if (count < 3) {
            return null;
          }

          const topRow = matchInfo.topRowByLane[lane];
          if (topRow < 0) {
            return null;
          }

          const isActive = selectedLane === lane || touchLane === lane;
          const top = Math.max(BOARD_PADDING - 16, BOARD_PADDING + topRow * (CELL_HEIGHT + CELL_GAP) - 18);
          const left = BOARD_PADDING + lane * (CELL_WIDTH + CELL_GAP) + 6;

          return (
            <View
              key={`match-callout-${lane}`}
              pointerEvents="none"
              style={[
                styles.matchCallout,
                isActive && styles.matchCalloutActive,
                { top, left },
              ]}
            >
              <View style={styles.matchCalloutPaws}>
                <View style={styles.matchCalloutPaw} />
                <View style={styles.matchCalloutPawSmall} />
              </View>
              <Text style={styles.matchCalloutText}>{isActive ? `MATCH x${count}` : `x${count}`}</Text>
            </View>
          );
        })}

        <View pointerEvents="none" style={styles.dangerLine} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  board: {
    backgroundColor: '#171a27',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#323859',
    padding: BOARD_PADDING,
    gap: CELL_GAP,
  },
  row: {
    flexDirection: 'row',
    gap: CELL_GAP,
  },
  cell: {
    width: CELL_WIDTH,
    height: CELL_HEIGHT,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#0f1220',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'visible',
  },
  emptyCell: {
    backgroundColor: '#0c0f1a',
  },
  touchCell: {
    backgroundColor: 'rgba(90, 150, 255, 0.08)',
  },
  matchCell: {
    borderColor: '#f6d26a',
    backgroundColor: 'rgba(246, 210, 106, 0.08)',
  },
  matchCellGlow: {
    position: 'absolute',
    left: 2,
    right: 2,
    top: 2,
    bottom: 2,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 232, 158, 0.8)',
  },
  brickShell: {
    width: 74,
    height: 30,
    overflow: 'visible',
  },
  brickShellMatch: {
    shadowColor: '#ffd76a',
    shadowOpacity: 0.48,
    shadowRadius: 7,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  brickShellTouch: {
    transform: [{ scale: 1.14 }, { translateY: -2 }],
    shadowOpacity: 0.68,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 10,
  },
  brick: {
    width: 74,
    height: 28,
    borderRadius: 9,
    borderWidth: 1.6,
    overflow: 'hidden',
    paddingHorizontal: 7,
    paddingTop: 6,
    paddingBottom: 2,
  },
  spriteClip: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 9,
    overflow: 'hidden',
  },
  dogBlockImage: {
    width: '100%',
    height: '100%',
    transform: [{ scale: 1.04 }],
  },
  specialBlockImage: {
    width: '100%',
    height: '100%',
    position: 'absolute',
    left: 0,
    top: 0,
  },
  specialBombBlockImage: {
    transform: [{ scaleX: 2.28 }, { scaleY: 1.16 }],
  },
  specialTimeStopBlockImage: {
    transform: [{ scaleX: 1.56 }, { scaleY: 1.12 }, { translateX: 8 }],
  },
  specialColorClearBlockImage: {
    transform: [{ scaleX: 1.24 }, { scaleY: 1.08 }, { translateX: 4 }],
  },
  specialBoardClearBlockImage: {
    transform: [{ scaleX: 1.18 }, { scaleY: 1.06 }, { translateX: 1 }],
  },
  brickTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 7,
    opacity: 0.82,
  },
  foreheadGlow: {
    position: 'absolute',
    top: 4,
    left: 24,
    right: 24,
    height: 5,
    borderRadius: 999,
    opacity: 0.35,
  },
  earRow: {
    position: 'absolute',
    top: -4,
    left: 10,
    right: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  ear: {
    width: 12,
    height: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  earPointy: {
    borderTopLeftRadius: 9,
    borderTopRightRadius: 1,
    transform: [{ rotate: '45deg' }],
  },
  earRound: {
    borderRadius: 999,
  },
  earFloppy: {
    borderTopLeftRadius: 6,
    borderTopRightRadius: 6,
    borderBottomLeftRadius: 12,
    borderBottomRightRadius: 12,
  },
  earInner: {
    width: 5,
    height: 7,
    borderRadius: 999,
    opacity: 0.82,
  },
  tail: {
    position: 'absolute',
    right: -5,
    top: 11,
    width: 10,
    height: 7,
    borderWidth: 1,
    borderTopRightRadius: 7,
    borderBottomRightRadius: 7,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    transform: [{ rotate: '22deg' }],
  },
  pawRow: {
    position: 'absolute',
    left: 19,
    right: 19,
    bottom: -2,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  paw: {
    width: 10,
    height: 6,
    borderRadius: 999,
    opacity: 0.95,
  },
  faceStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    position: 'relative',
  },
  faceCap: {
    position: 'absolute',
    top: 1,
    left: 16,
    right: 16,
    height: 8,
    borderBottomLeftRadius: 9,
    borderBottomRightRadius: 9,
    opacity: 0.3,
  },
  eyeRow: {
    position: 'absolute',
    top: 6,
    left: 18,
    right: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  eye: {
    width: 6,
    height: 4,
    borderRadius: 999,
    alignItems: 'flex-end',
    justifyContent: 'flex-start',
  },
  eyeShine: {
    width: 2,
    height: 2,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    marginTop: 1,
    marginRight: 1,
    opacity: 0.95,
  },
  eyeRowSurprised: {
    top: 5,
    left: 17,
    right: 17,
  },
  eyeSurprised: {
    width: 7,
    height: 7,
    borderRadius: 999,
  },
  markRow: {
    position: 'absolute',
    top: 3,
    left: 14,
    right: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cheekMark: {
    width: 8,
    height: 4,
    borderRadius: 999,
    opacity: 0.45,
  },
  maskMark: {
    position: 'absolute',
    top: 2,
    left: 15,
    right: 15,
    height: 6,
    borderRadius: 999,
    opacity: 0.32,
  },
  fluffMark: {
    width: 7,
    height: 6,
    borderRadius: 999,
    opacity: 0.58,
  },
  fluffCenterMark: {
    width: 11,
    height: 7,
    borderRadius: 999,
    opacity: 0.42,
  },
  spotLarge: {
    width: 7,
    height: 7,
    borderRadius: 999,
    opacity: 0.8,
  },
  spotSmall: {
    width: 4,
    height: 4,
    borderRadius: 999,
    opacity: 0.85,
  },
  stripeMark: {
    position: 'absolute',
    top: 1,
    width: 7,
    height: 9,
    borderRadius: 999,
    opacity: 0.35,
  },
  patchMark: {
    position: 'absolute',
    top: 3,
    left: 14,
    width: 11,
    height: 8,
    borderRadius: 999,
    opacity: 0.45,
  },
  browMark: {
    width: 8,
    height: 2,
    borderRadius: 999,
    opacity: 0.88,
  },
  muzzle: {
    width: 22,
    height: 11,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'flex-start',
    paddingTop: 1,
    marginBottom: 3,
    overflow: 'visible',
  },
  muzzleSurprised: {
    height: 12,
    justifyContent: 'flex-start',
    paddingTop: 1,
  },
  chin: {
    position: 'absolute',
    width: 16,
    height: 7,
    bottom: -2,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    opacity: 0.95,
  },
  nose: {
    width: 8,
    height: 5,
    borderRadius: 999,
  },
  smileLine: {
    width: 10,
    height: 4,
    borderBottomWidth: 1.4,
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
    marginTop: 1,
  },
  tongue: {
    width: 6,
    height: 4,
    borderBottomLeftRadius: 5,
    borderBottomRightRadius: 5,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    marginTop: 1,
    opacity: 0.9,
  },
  snoutFreckles: {
    position: 'absolute',
    bottom: 9,
    left: 17,
    right: 17,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  snoutFreckle: {
    width: 3,
    height: 3,
    borderRadius: 999,
    opacity: 0.4,
  },
  shockMouth: {
    width: 7,
    height: 8,
    borderWidth: 1.6,
    borderRadius: 999,
    backgroundColor: '#fff7e9',
    marginTop: 1,
  },
  collar: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 2,
    height: 3,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  collarTag: {
    width: 6,
    height: 6,
    borderRadius: 999,
    marginTop: 5,
  },
  readyBadge: {
    position: 'absolute',
    left: 4,
    bottom: 2,
    minWidth: 26,
    height: 12,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  readyBadgeText: {
    color: '#2a304a',
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 0.25,
  },
  matchBadge: {
    position: 'absolute',
    left: 4,
    top: 2,
    minWidth: 18,
    height: 12,
    borderRadius: 999,
    backgroundColor: '#fff0b0',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  matchBadgeText: {
    color: '#5e4805',
    fontSize: 7,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  itemGlyphWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specialItemBlockImage: {
    width: 58,
    height: 24,
  },
  specialItemPreviewBadge: {
    position: 'absolute',
    right: 6,
    top: 3,
    width: 12,
    height: 12,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  specialItemPreviewCore: {
    width: 6,
    height: 6,
    borderRadius: 999,
  },
  itemPlate: {
    position: 'absolute',
    width: 26,
    height: 18,
    borderRadius: 8,
    borderWidth: 1.4,
    backgroundColor: '#25304e',
    borderColor: '#8ca0d8',
    opacity: 0.96,
  },
  itemTimePlate: {
    backgroundColor: '#222c56',
    borderColor: '#97a2ff',
  },
  itemColumnPlate: {
    backgroundColor: '#1f3b4c',
    borderColor: '#8dd4ff',
  },
  itemRowPlate: {
    backgroundColor: '#4b3d1e',
    borderColor: '#ffe08a',
  },
  itemBombShadow: {
    position: 'absolute',
    width: 24,
    height: 8,
    bottom: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(13, 15, 24, 0.28)',
  },
  itemBombCap: {
    position: 'absolute',
    top: 4,
    width: 12,
    height: 7,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    backgroundColor: '#9097a8',
    borderWidth: 1.2,
    borderColor: '#dde3ef',
    zIndex: 2,
  },
  itemBombFuseStem: {
    position: 'absolute',
    top: 1,
    right: 20,
    width: 7,
    height: 3,
    backgroundColor: '#7e5a31',
    borderRadius: 999,
    transform: [{ rotate: '-18deg' }],
    zIndex: 3,
  },
  itemBombBody: {
    width: 20,
    height: 20,
    borderRadius: 999,
    backgroundColor: '#242936',
    borderWidth: 1.6,
    borderColor: '#eef2f8',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  itemBombInnerRing: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
  },
  itemBombShine: {
    position: 'absolute',
    left: 4,
    top: 4,
    width: 5,
    height: 5,
    borderRadius: 999,
    backgroundColor: '#f6fbff',
    opacity: 0.92,
  },
  itemBombHighlightArc: {
    position: 'absolute',
    right: 3,
    bottom: 4,
    width: 7,
    height: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
    transform: [{ rotate: '-22deg' }],
  },
  itemBombFuse: {
    position: 'absolute',
    width: 10,
    height: 3,
    top: 2,
    right: 16,
    backgroundColor: '#d8a158',
    borderRadius: 999,
    transform: [{ rotate: '-38deg' }],
    zIndex: 3,
  },
  itemBombSpark: {
    position: 'absolute',
    top: -1,
    right: 11,
    width: 12,
    height: 12,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  itemBombSparkRay: {
    position: 'absolute',
    width: 2,
    height: 9,
    borderRadius: 999,
    backgroundColor: '#ffd166',
  },
  itemBombSparkCore: {
    width: 4,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#fff1a6',
  },
  itemBombSparkRayA: {
    transform: [{ rotate: '0deg' }],
  },
  itemBombSparkRayB: {
    transform: [{ rotate: '60deg' }],
  },
  itemBombSparkRayC: {
    transform: [{ rotate: '-60deg' }],
  },
  itemClockOuter: {
    width: 18,
    height: 18,
    borderRadius: 999,
    backgroundColor: '#dbe2ff',
    borderWidth: 1.5,
    borderColor: '#5f6dcb',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemClockInner: {
    width: 12,
    height: 12,
    borderRadius: 999,
    backgroundColor: '#ffffff',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemClockHandLong: {
    position: 'absolute',
    width: 1.8,
    height: 5,
    backgroundColor: '#5f6dcb',
    borderRadius: 999,
    transform: [{ translateY: -1 }, { rotate: '22deg' }],
  },
  itemClockHandShort: {
    position: 'absolute',
    width: 1.8,
    height: 4,
    backgroundColor: '#7f86ff',
    borderRadius: 999,
    transform: [{ translateX: 1.5 }, { rotate: '-64deg' }],
  },
  itemClockCenterDot: {
    width: 3,
    height: 3,
    borderRadius: 999,
    backgroundColor: '#4b58b5',
  },
  itemPrismOuter: {
    width: 16,
    height: 16,
    transform: [{ rotate: '45deg' }],
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemPrismMid: {
    width: 13,
    height: 13,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemPrismCore: {
    width: 6,
    height: 6,
    borderRadius: 2,
    opacity: 0.95,
  },
  itemPrismSpark: {
    position: 'absolute',
    width: 5,
    height: 5,
    borderRadius: 999,
    opacity: 0.9,
  },
  itemPrismSparkA: {
    top: 6,
    right: 23,
  },
  itemPrismSparkB: {
    bottom: 5,
    left: 23,
  },
  itemBeamColumn: {
    width: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBeamCoreVertical: {
    width: 6,
    height: 13,
    borderRadius: 999,
    backgroundColor: '#a7deff',
    borderWidth: 1.5,
    borderColor: '#2d8ec6',
  },
  itemBeamCap: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderLeftWidth: 5,
    borderRightWidth: 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
  itemBeamCapTop: {
    top: 1,
    borderBottomWidth: 6,
    borderBottomColor: '#d9f2ff',
  },
  itemBeamCapBottom: {
    bottom: 1,
    borderTopWidth: 6,
    borderTopColor: '#d9f2ff',
  },
  itemBeamRow: {
    width: 20,
    height: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemBeamCoreHorizontal: {
    width: 16,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#fff0b0',
    borderWidth: 1.5,
    borderColor: '#caa126',
  },
  itemBeamSideCap: {
    position: 'absolute',
    width: 0,
    height: 0,
    borderTopWidth: 5,
    borderBottomWidth: 5,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  itemBeamSideCapLeft: {
    left: 1,
    borderRightWidth: 6,
    borderRightColor: '#fff8d4',
  },
  itemBeamSideCapRight: {
    right: 1,
    borderLeftWidth: 6,
    borderLeftColor: '#fff8d4',
  },
  rainbowItemGlow: {
    position: 'absolute',
    top: 3,
    left: 8,
    right: 8,
    bottom: 3,
    borderRadius: 9,
    borderWidth: 1.5,
    opacity: 0.92,
  },
  rainbowItemCore: {
    position: 'absolute',
    top: 7,
    left: 20,
    right: 20,
    bottom: 7,
    borderRadius: 999,
    opacity: 0.92,
  },
  activeItemTapOverlay: {
    position: 'absolute',
    left: 3,
    right: 3,
    top: 3,
    bottom: 3,
    borderRadius: 9,
    backgroundColor: 'transparent',
    borderWidth: 0,
    shadowOpacity: 0,
    shadowRadius: 0,
    shadowOffset: { width: 0, height: 0 },
    elevation: 0,
  },
  activeTimeStopOverlay: {
    backgroundColor: 'transparent',
  },
  activeBombOverlay: {
    backgroundColor: 'transparent',
  },
  activeBoardClearOverlay: {
    backgroundColor: 'transparent',
  },
  surpriseBubble: {
    position: 'absolute',
    top: -8,
    right: 12,
    width: 15,
    height: 15,
    borderRadius: 999,
    backgroundColor: '#fff5ca',
    borderWidth: 1,
    borderColor: '#e4bf4f',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 4,
  },
  surpriseBubbleText: {
    color: '#7b5600',
    fontSize: 10,
    fontWeight: '900',
    lineHeight: 11,
  },
  clearBurst: {
    position: 'absolute',
    width: 72,
    height: 28,
    borderRadius: 999,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  clearBurstRing: {
    position: 'absolute',
    width: 54,
    height: 20,
    borderRadius: 999,
    borderWidth: 2,
  },
  clearBurstTargetFocus: {
    position: 'absolute',
    width: 62,
    height: 24,
    borderRadius: 999,
    borderWidth: 2.4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  clearBurstTargetCore: {
    width: 20,
    height: 8,
    borderRadius: 999,
    opacity: 0.9,
  },
  clearBurstSourceGlow: {
    position: 'absolute',
    width: 60,
    height: 24,
    borderRadius: 999,
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  clearBurstCore: {
    width: 28,
    height: 12,
    borderRadius: 999,
    opacity: 0.8,
  },
  clearBurstFlash: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 999,
    opacity: 0.72,
  },
  clearBurstSpark: {
    position: 'absolute',
    top: 9,
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  clearBurstSparkLeft: {
    left: 7,
  },
  clearBurstSparkRight: {
    right: 7,
  },
  clearBurstSparkTop: {
    top: 2,
    alignSelf: 'center',
  },
  clearBurstPaw: {
    position: 'absolute',
    width: 16,
    height: 16,
  },
  clearBurstPawLeft: {
    left: 6,
    top: -2,
  },
  clearBurstPawRight: {
    right: 6,
    top: 0,
  },
  clearBurstPawPad: {
    position: 'absolute',
    left: 3,
    bottom: 1,
    width: 9,
    height: 7,
    borderRadius: 999,
    backgroundColor: '#fff6d0',
  },
  clearBurstToe: {
    position: 'absolute',
    width: 4,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#fff6d0',
  },
  clearBurstToeA: {
    left: 1,
    top: 3,
  },
  clearBurstToeB: {
    left: 6,
    top: 0,
  },
  clearBurstToeC: {
    right: 1,
    top: 3,
  },
  tutorialHighlight: {
    position: 'absolute',
    width: 66,
    height: 30,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#ffe580',
    backgroundColor: 'rgba(255, 211, 76, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutorialItemHighlight: {
    borderColor: '#7fd3ff',
    backgroundColor: 'rgba(95, 195, 255, 0.22)',
  },
  tutorialEffectHighlight: {
    borderColor: '#ffb86b',
    backgroundColor: 'rgba(255, 163, 79, 0.18)',
  },
  tutorialHighlightInner: {
    width: '100%',
    height: '100%',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 249, 214, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tutorialHighlightLabel: {
    color: '#fffbe7',
    fontSize: 12,
    fontWeight: '900',
  },
  matchCallout: {
    position: 'absolute',
    minWidth: 42,
    height: 18,
    borderRadius: 999,
    backgroundColor: 'rgba(14, 18, 33, 0.84)',
    borderWidth: 1,
    borderColor: '#ffe082',
    paddingHorizontal: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  matchCalloutActive: {
    backgroundColor: '#fff0b5',
    borderColor: '#fff5d8',
  },
  matchCalloutPaws: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  matchCalloutPaw: {
    width: 6,
    height: 6,
    borderRadius: 999,
    backgroundColor: '#ffcb5b',
  },
  matchCalloutPawSmall: {
    width: 4,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#ffcb5b',
    opacity: 0.8,
  },
  matchCalloutText: {
    color: '#ffefca',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
  dangerLine: {
    position: 'absolute',
    left: 6,
    right: 6,
    bottom: 6,
    height: 2,
    backgroundColor: '#ff4d5a',
    opacity: 0.9,
  },
  selectedLaneGuide: {
    position: 'absolute',
    top: BOARD_PADDING,
    bottom: BOARD_PADDING,
    borderWidth: 2,
    borderColor: 'rgba(176, 206, 255, 0.9)',
    backgroundColor: 'rgba(120, 164, 255, 0.22)',
    borderRadius: 8,
  },
});
