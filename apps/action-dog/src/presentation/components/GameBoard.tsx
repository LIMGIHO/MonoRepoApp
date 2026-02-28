import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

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

  return (
    <View style={styles.wrapper}>
      <View style={styles.board}>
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
    alignItems: 'center',
    justifyContent: 'center',
  },
  board: {
    backgroundColor: '#171a27',
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#323859',
    padding: 6,
    gap: 4,
  },
  row: {
    flexDirection: 'row',
    gap: 4,
  },
  cell: {
    width: 88,
    height: 30,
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
    width: 84,
    height: 26,
    borderRadius: 6,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'space-between',
    paddingHorizontal: 5,
    paddingVertical: 2,
  },
  brickSelected: {
    transform: [{ scale: 1.04 }],
    shadowColor: '#ffffff',
    shadowOpacity: 0.35,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 0 },
    elevation: 3,
  },
  brickTouch: {
    transform: [{ scale: 1.08 }],
  },
  brickTop: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: 6,
    opacity: 0.75,
  },
  faceRow: {
    marginTop: 5,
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
    height: 3,
    borderRadius: 2,
    opacity: 0.82,
  },
  dotRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 3,
    marginBottom: 1,
  },
  dot: {
    width: 2,
    height: 2,
    borderRadius: 1,
    opacity: 0.7,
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
});
