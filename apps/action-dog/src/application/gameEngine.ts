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

const pickRandomColor = (random: () => number): BlockColor => {
  const index = Math.floor(random() * BLOCK_COLORS.length);
  return BLOCK_COLORS[index] ?? BLOCK_COLORS[0];
};

const pickRowColor = (board: BoardCell[][], lane: number, random: () => number): BlockColor => {
  const top = board[0]?.[lane] ?? null;
  const second = board[1]?.[lane] ?? null;

  if (!top || !second || top !== second) {
    return pickRandomColor(random);
  }

  const candidates = BLOCK_COLORS.filter((color) => color !== top);
  const index = Math.floor(random() * candidates.length);
  return candidates[index] ?? candidates[0] ?? BLOCK_COLORS[0];
};

const pushNewRow = (board: BoardCell[][], random: () => number): BoardCell[][] => {
  const nextBoard = cloneBoard(board);

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    for (let row = BOARD_ROWS - 1; row >= 1; row -= 1) {
      nextBoard[row][lane] = nextBoard[row - 1][lane];
    }

    nextBoard[0][lane] = pickRowColor(board, lane, random);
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

const spawnRow = (state: GameState, random: () => number): GameState => {
  if (state.phase !== 'playing') {
    return state;
  }

  if (hasReachedDangerLine(state.board)) {
    return {
      ...state,
      phase: 'game_over',
      gameOverReason: 'danger_line',
      selectedLane: null,
      combo: 0,
    };
  }

  return {
    ...state,
    board: pushNewRow(state.board, random),
    gameOverReason: null,
  };
};

export const createInitialGameState = (): GameState => ({
  phase: 'playing',
  board: createEmptyBoard(),
  selectedLane: null,
  gameOverReason: null,
  score: 0,
  combo: 0,
  bestCombo: 0,
  removedBlocks: 0,
  elapsedMs: 0,
  rowIntervalMs: ROW_GENERATE_INTERVAL_MS,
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
  };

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
      combo: 0,
    };
  }

  const sourceRow = sourceHeight - 1;
  const movingBlock = state.board[sourceRow][sourceLane];
  if (!movingBlock) {
    return {
      ...state,
      selectedLane: null,
      combo: 0,
    };
  }

  const nextBoard = cloneBoard(state.board);
  nextBoard[sourceRow][sourceLane] = null;
  nextBoard[targetHeight][lane] = movingBlock;

  const removedResult = removeBottomMatch(nextBoard, lane);
  if (removedResult.removed === 0) {
    return {
      ...state,
      board: nextBoard,
      selectedLane: null,
      combo: 0,
      gameOverReason: null,
    };
  }

  const nextCombo = state.combo + 1;
  const scoreGained = removedResult.removed * SCORE_PER_BLOCK * nextCombo;

  return {
    ...state,
    board: removedResult.board,
    selectedLane: null,
    combo: nextCombo,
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
