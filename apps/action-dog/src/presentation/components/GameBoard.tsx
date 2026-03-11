import React, { useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';

import {
  BLOCK_ACCENT_HEX,
  BLOCK_BORDER_HEX,
  BLOCK_COLOR_HEX,
  BOARD_ROWS,
  LANE_COUNT,
} from '../../domain/gameConstants';
import { BlockColor, BoardCell } from '../../domain/gameTypes';

interface GameBoardProps {
  board: BoardCell[][];
  selectedLane: number | null;
  touchLane: number | null;
}

const BOARD_PADDING = 6;
const CELL_GAP = 4;
const CELL_WIDTH = 78;
const CELL_HEIGHT = 32;
const BOARD_WIDTH = BOARD_PADDING * 2 + CELL_WIDTH * LANE_COUNT + CELL_GAP * (LANE_COUNT - 1);
const BOARD_HEIGHT = BOARD_PADDING * 2 + CELL_HEIGHT * BOARD_ROWS + CELL_GAP * (BOARD_ROWS - 1);
const ITEM_SYMBOL: Partial<Record<BlockColor, string>> = {
  item_bomb: '💣',
  item_col_clear: '↕',
  item_row_clear: '↔',
};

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

const BrickCell = ({
  color,
  isSelected,
  isTouching,
}: {
  color: BlockColor;
  isSelected: boolean;
  isTouching: boolean;
}) => {
  const borderColor = BLOCK_BORDER_HEX[color];

  return (
    <View
      style={[
        styles.brick,
        {
          backgroundColor: BLOCK_COLOR_HEX[color],
          borderColor,
        },
        isSelected && styles.brickSelected,
        isTouching && styles.brickTouch,
      ]}
    >
      <View style={[styles.brickTop, { backgroundColor: BLOCK_ACCENT_HEX[color] }]} />
      <View style={styles.faceRow}>
        <View style={[styles.eye, { backgroundColor: borderColor }]} />
        <View style={[styles.mouth, { backgroundColor: borderColor }]} />
        <View style={[styles.eye, { backgroundColor: borderColor }]} />
      </View>
      {ITEM_SYMBOL[color] ? <Text style={styles.itemSymbol}>{ITEM_SYMBOL[color]}</Text> : null}
      <View style={styles.dotRow}>
        <View style={[styles.dot, { backgroundColor: borderColor }]} />
        <View style={[styles.dot, { backgroundColor: borderColor }]} />
        <View style={[styles.dot, { backgroundColor: borderColor }]} />
      </View>
    </View>
  );
};

export function GameBoard({ board, selectedLane, touchLane }: GameBoardProps) {
  const bottomRows = useMemo(() => getBottomRows(board), [board]);
  const [wrapperSize, setWrapperSize] = useState({ width: BOARD_WIDTH, height: BOARD_HEIGHT });
  const scale = Math.max(
    1,
    Math.min(wrapperSize.width / BOARD_WIDTH, wrapperSize.height / BOARD_HEIGHT),
  );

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

              return (
                <View key={`cell-${rowIndex}-${lane}`} style={[styles.cell, !color && styles.emptyCell]}>
                  {color ? (
                    <BrickCell color={color} isSelected={isSelected} isTouching={isTouching} />
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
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
  },
  emptyCell: {
    backgroundColor: '#0c0f1a',
  },
  brick: {
    width: 74,
    height: 28,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  brickSelected: {
    transform: [{ scale: 1.08 }],
    borderWidth: 2.4,
    borderColor: '#ffffff',
    shadowColor: '#a6c7ff',
    shadowOpacity: 0.52,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  brickTouch: {
    transform: [{ scale: 1.08 }],
  },
  brickTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 7,
    opacity: 0.75,
  },
  faceRow: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  eye: {
    width: 6,
    height: 5,
    borderRadius: 1,
  },
  mouth: {
    width: 18,
    height: 4,
    borderRadius: 2,
    opacity: 0.82,
  },
  dotRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 3,
    marginBottom: 2,
  },
  dot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    opacity: 0.7,
  },
  itemSymbol: {
    position: 'absolute',
    alignSelf: 'center',
    top: 7,
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 1,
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
    borderWidth: 1.5,
    borderColor: 'rgba(176, 206, 255, 0.55)',
    backgroundColor: 'rgba(120, 164, 255, 0.12)',
    borderRadius: 8,
  },
});
