import {
  BLOCK_COLORS,
  BOARD_ROWS,
  LANE_COUNT,
  MIN_MATCH_COUNT,
  ROW_GENERATE_INTERVAL_MS,
  SCORE_PER_BLOCK,
  START_ROWS,
} from '../domain/gameConstants';
import { BlockColor, BoardCell, GamePhase, GameState } from '../domain/gameTypes';

const createEmptyBoard = (): BoardCell[][] =>
  Array.from({ length: BOARD_ROWS }, () => Array.from<BoardCell>({ length: LANE_COUNT }).fill(null));

const cloneBoard = (board: BoardCell[][]): BoardCell[][] => board.map((row) => [...row]);
const COMBO_GRACE_MS = 3_000;
const COMBO_MISS_ALLOWANCE = 3;

const getAvailableColorCount = (score: number): number => {
  if (score >= 90_000) {
    return 7;
  }
  if (score >= 50_000) {
    return 6;
  }
  if (score >= 25_000) {
    return 5;
  }
  if (score >= 10_000) {
    return 4;
  }
  return 3;
};

const getRowIntervalByScore = (score: number): number => {
  if (score >= 90_000) {
    return 2_800;
  }
  if (score >= 50_000) {
    return 3_200;
  }
  if (score >= 25_000) {
    return 3_500;
  }
  if (score >= 10_000) {
    return 3_800;
  }
  return ROW_GENERATE_INTERVAL_MS;
};

const getAvailableColors = (score: number): BlockColor[] => {
  const count = getAvailableColorCount(score);
  return BLOCK_COLORS.slice(0, count);
};

const getLaneHeight = (board: BoardCell[][], lane: number): number => {
  let count = 0;
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    if (board[row][lane] === null) {
      break;
    }
    count += 1;
  }
  return count;
};

const hasReachedDangerLine = (board: BoardCell[][]): boolean => {
  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    if (getLaneHeight(board, lane) >= BOARD_ROWS) {
      return true;
    }
  }
  return false;
};

const pickRandomColor = (random: () => number, availableColors: BlockColor[]): BlockColor => {
  const index = Math.floor(random() * availableColors.length);
  return availableColors[index] ?? availableColors[0] ?? BLOCK_COLORS[0];
};

const pickRowColor = (
  board: BoardCell[][],
  lane: number,
  random: () => number,
  availableColors: BlockColor[],
): BlockColor => {
  const top = board[0]?.[lane] ?? null;
  const second = board[1]?.[lane] ?? null;

  if (!top || !second || top !== second) {
    return pickRandomColor(random, availableColors);
  }

  const candidates = availableColors.filter((color) => color !== top);
  const index = Math.floor(random() * candidates.length);
  return candidates[index] ?? candidates[0] ?? availableColors[0] ?? BLOCK_COLORS[0];
};

const pushNewRow = (board: BoardCell[][], random: () => number, score: number): BoardCell[][] => {
  const nextBoard = cloneBoard(board);
  const availableColors = getAvailableColors(score);

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    for (let row = BOARD_ROWS - 1; row >= 1; row -= 1) {
      nextBoard[row][lane] = nextBoard[row - 1][lane];
    }

    nextBoard[0][lane] = pickRowColor(board, lane, random, availableColors);
  }

  return nextBoard;
};

const canRemoveBottomMatch = (board: BoardCell[][], lane: number): boolean => {
  const laneHeight = getLaneHeight(board, lane);
  if (laneHeight < MIN_MATCH_COUNT) {
    return false;
  }

  const lastRow = laneHeight - 1;
  const color = board[lastRow][lane];
  if (!color) {
    return false;
  }

  for (let offset = 1; offset < MIN_MATCH_COUNT; offset += 1) {
    if (board[lastRow - offset][lane] !== color) {
      return false;
    }
  }

  return true;
};

const removeBottomMatch = (board: BoardCell[][], lane: number): { board: BoardCell[][]; removed: number } => {
  if (!canRemoveBottomMatch(board, lane)) {
    return { board, removed: 0 };
  }

  const nextBoard = cloneBoard(board);
  const lastRow = getLaneHeight(nextBoard, lane) - 1;

  for (let offset = 0; offset < MIN_MATCH_COUNT; offset += 1) {
    nextBoard[lastRow - offset][lane] = null;
  }

  return {
    board: nextBoard,
    removed: MIN_MATCH_COUNT,
  };
};

const isComboActive = (state: GameState): boolean =>
  state.combo > 0 && state.elapsedMs <= state.comboExpiresAtMs;

const resetCombo = (state: GameState): GameState => ({
  ...state,
  combo: 0,
  comboMissCount: 0,
  comboExpiresAtMs: 0,
});

const spawnRow = (state: GameState, random: () => number): GameState => {
  if (state.phase !== 'playing') {
    return state;
  }

  if (hasReachedDangerLine(state.board)) {
    return resetCombo({
      ...state,
      phase: 'game_over',
      gameOverReason: 'danger_line',
      selectedLane: null,
    });
  }

  return {
    ...state,
    board: pushNewRow(state.board, random, state.score),
    gameOverReason: null,
  };
};

export const forceDropRow = (state: GameState, random: () => number): GameState => {
  if (state.phase !== 'playing') {
    return state;
  }

  const nextState: GameState = {
    ...state,
    selectedLane: null,
    rowIntervalMs: getRowIntervalByScore(state.score),
  };

  return spawnRow(nextState, random);
};

export const createInitialGameState = (): GameState => ({
  phase: 'playing',
  board: createEmptyBoard(),
  selectedLane: null,
  gameOverReason: null,
  score: 0,
  combo: 0,
  comboMissCount: 0,
  comboExpiresAtMs: 0,
  bestCombo: 0,
  removedBlocks: 0,
  elapsedMs: 0,
  rowIntervalMs: getRowIntervalByScore(0),
  rowAccumulatorMs: 0,
});

export const restartGame = (random: () => number): GameState => {
  let state = createInitialGameState();

  for (let index = 0; index < START_ROWS; index += 1) {
    state = spawnRow(state, random);
  }

  return {
    ...state,
    selectedLane: null,
    combo: 0,
    comboMissCount: 0,
    comboExpiresAtMs: 0,
    gameOverReason: null,
  };
};

export const stepGame = (state: GameState, deltaMs: number, random: () => number): GameState => {
  if (state.phase !== 'playing') {
    return state;
  }

  let nextState: GameState = {
    ...state,
    elapsedMs: state.elapsedMs + deltaMs,
    rowAccumulatorMs: state.rowAccumulatorMs + deltaMs,
    rowIntervalMs: getRowIntervalByScore(state.score),
  };

  if (nextState.combo > 0 && !isComboActive(nextState)) {
    nextState = resetCombo(nextState);
  }

  while (nextState.rowAccumulatorMs >= nextState.rowIntervalMs && nextState.phase === 'playing') {
    nextState = {
      ...nextState,
      rowAccumulatorMs: nextState.rowAccumulatorMs - nextState.rowIntervalMs,
      selectedLane: null,
    };

    nextState = spawnRow(nextState, random);
  }

  return nextState;
};

export const tapLane = (state: GameState, lane: number): GameState => {
  if (state.phase !== 'playing') {
    return state;
  }

  if (lane < 0 || lane >= LANE_COUNT) {
    return state;
  }

  const laneHeight = getLaneHeight(state.board, lane);

  if (state.selectedLane === null) {
    if (laneHeight === 0) {
      return state;
    }

    return {
      ...state,
      selectedLane: lane,
    };
  }

  if (state.selectedLane === lane) {
    return {
      ...state,
      selectedLane: null,
    };
  }

  const sourceLane = state.selectedLane;
  const sourceHeight = getLaneHeight(state.board, sourceLane);
  const targetHeight = laneHeight;

  if (sourceHeight === 0 || targetHeight >= BOARD_ROWS) {
    return {
      ...state,
      selectedLane: null,
    };
  }

  const sourceRow = sourceHeight - 1;
  const movingBlock = state.board[sourceRow][sourceLane];
  if (!movingBlock) {
    return {
      ...state,
      selectedLane: null,
    };
  }

  const nextBoard = cloneBoard(state.board);
  nextBoard[sourceRow][sourceLane] = null;
  nextBoard[targetHeight][lane] = movingBlock;

  const removedResult = removeBottomMatch(nextBoard, lane);
  const comboActive = isComboActive(state);
  const baseCombo = comboActive ? state.combo : 0;
  const baseMissCount = comboActive ? state.comboMissCount : 0;

  if (removedResult.removed === 0) {
    if (baseCombo === 0) {
      return {
        ...state,
        board: nextBoard,
        selectedLane: null,
        combo: 0,
        comboMissCount: 0,
        comboExpiresAtMs: 0,
        gameOverReason: null,
      };
    }

    const nextMissCount = baseMissCount + 1;
    if (nextMissCount > COMBO_MISS_ALLOWANCE) {
      return {
        ...state,
        board: nextBoard,
        selectedLane: null,
        combo: 0,
        comboMissCount: 0,
        comboExpiresAtMs: 0,
        gameOverReason: null,
      };
    }

    return {
      ...state,
      board: nextBoard,
      selectedLane: null,
      combo: baseCombo,
      comboMissCount: nextMissCount,
      comboExpiresAtMs: state.comboExpiresAtMs,
      gameOverReason: null,
    };
  }

  const nextCombo = baseCombo + 1;
  const scoreGained = removedResult.removed * SCORE_PER_BLOCK * nextCombo;

  return {
    ...state,
    board: removedResult.board,
    selectedLane: null,
    combo: nextCombo,
    comboMissCount: 0,
    comboExpiresAtMs: state.elapsedMs + COMBO_GRACE_MS,
    bestCombo: Math.max(state.bestCombo, nextCombo),
    removedBlocks: state.removedBlocks + removedResult.removed,
    score: state.score + scoreGained,
    gameOverReason: null,
  };
};

export const setGamePhase = (state: GameState, phase: GamePhase): GameState => {
  if (state.phase === 'game_over') {
    return state;
  }

  if (state.phase === phase) {
    return state;
  }

  return {
    ...state,
    phase,
  };
};
