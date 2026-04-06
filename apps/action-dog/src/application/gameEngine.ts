import {
  BLOCK_COLORS,
  BOARD_ROWS,
  LANE_COUNT,
  MIN_MATCH_COUNT,
  ROW_GENERATE_INTERVAL_MS,
  SCORE_PER_BLOCK,
  START_ROWS,
} from '../domain/gameConstants';
import { getAvailableNormalColorsByScore, getColorClearTargetColor } from '../domain/itemRules';
import { BlockColor, BoardCell, ClearedCell, GamePhase, GameState, ItemBlockType, SpecialItemEffectKind } from '../domain/gameTypes';

const createEmptyBoard = (): BoardCell[][] =>
  Array.from({ length: BOARD_ROWS }, () => Array.from<BoardCell>({ length: LANE_COUNT }).fill(null));

const cloneBoard = (board: BoardCell[][]): BoardCell[][] => board.map((row) => [...row]);
const COMBO_GRACE_MS = 3_000;
const COMBO_MISS_ALLOWANCE = 3;
const ITEM_MIN_SCORE = 8_000;
const ITEM_BASE_SPAWN_CHANCE = 0.05;
const ITEM_DANGER_BONUS_CHANCE = 0.04;
const ITEM_DANGER_SPECIAL_BONUS_CHANCE = 0.05;
const ITEM_COOLDOWN_MS = 10_000;
const ITEM_PITY_ROWS = 12;
const TIME_STOP_MS = 5_000;

const getItemScoreBonusChance = (score: number): number => {
  if (score >= 1_200_000) {
    return 0.04;
  }
  if (score >= 800_000) {
    return 0.03;
  }
  if (score >= 500_000) {
    return 0.02;
  }
  if (score >= 250_000) {
    return 0.01;
  }
  return 0;
};

const MIN_ROW_INTERVAL_MS = 1_000;
const MID_ROW_INTERVAL_MS = 2_000;
const EARLY_ROW_INTERVAL_MS = 4_000;
const EARLY_ROW_INTERVAL_SCORE = 100_000;
const MID_ROW_INTERVAL_SCORE = 1_000_000;
const MAX_ROW_INTERVAL_SCORE = 1_500_000;

const getRowIntervalByScore = (score: number): number => {
  if (score <= 0) {
    return ROW_GENERATE_INTERVAL_MS;
  }

  if (score <= EARLY_ROW_INTERVAL_SCORE) {
    return EARLY_ROW_INTERVAL_MS;
  }

  if (score <= MID_ROW_INTERVAL_SCORE) {
    const progress = (score - EARLY_ROW_INTERVAL_SCORE) / (MID_ROW_INTERVAL_SCORE - EARLY_ROW_INTERVAL_SCORE);
    const interval = EARLY_ROW_INTERVAL_MS + (MID_ROW_INTERVAL_MS - EARLY_ROW_INTERVAL_MS) * progress;
    return Math.round(interval);
  }

  if (score >= MAX_ROW_INTERVAL_SCORE) {
    return MIN_ROW_INTERVAL_MS;
  }

  const progress = (score - MID_ROW_INTERVAL_SCORE) / (MAX_ROW_INTERVAL_SCORE - MID_ROW_INTERVAL_SCORE);
  const interval = MID_ROW_INTERVAL_MS + (MIN_ROW_INTERVAL_MS - MID_ROW_INTERVAL_MS) * progress;
  return Math.round(interval);
};

const getAvailableColors = (score: number): BlockColor[] => getAvailableNormalColorsByScore(score);

const isItemBlock = (cell: BoardCell): cell is ItemBlockType =>
  cell === 'item_bomb' ||
  cell === 'item_col_clear' ||
  cell === 'item_row_clear' ||
  cell === 'item_color_clear' ||
  cell === 'item_time_stop' ||
  cell === 'item_board_clear';

const isTapActivatedItem = (
  cell: BoardCell,
): cell is 'item_bomb' | 'item_color_clear' | 'item_time_stop' | 'item_board_clear' =>
  cell === 'item_bomb' || cell === 'item_color_clear' || cell === 'item_time_stop' || cell === 'item_board_clear';

const getSpecialEffectKindFromItem = (item: ItemBlockType): SpecialItemEffectKind | null => {
  if (item === 'item_color_clear') {
    return 'color_clear';
  }
  if (item === 'item_time_stop') {
    return 'time_stop';
  }
  if (item === 'item_board_clear') {
    return 'board_clear';
  }
  return null;
};

const isNormalBlock = (cell: BoardCell): cell is BlockColor =>
  cell !== null && !isItemBlock(cell);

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

const isInDangerState = (board: BoardCell[][]): boolean => {
  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    if (getLaneHeight(board, lane) >= BOARD_ROWS - 2) {
      return true;
    }
  }
  return false;
};

const getHighestLaneHeight = (board: BoardCell[][]): number => {
  let maxHeight = 0;
  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    maxHeight = Math.max(maxHeight, getLaneHeight(board, lane));
  }
  return maxHeight;
};

const getBoardClearSpawnChance = (board: BoardCell[][]): number => {
  const highestLaneHeight = getHighestLaneHeight(board);
  if (highestLaneHeight >= 10) {
    return 0.1;
  }
  if (highestLaneHeight >= 8) {
    return 0.05;
  }
  return 0;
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

const pickRandomItemType = (random: () => number, board: BoardCell[][]): ItemBlockType => {
  const roll = random();
  const specialBonus = isInDangerState(board) ? ITEM_DANGER_SPECIAL_BONUS_CHANCE : 0;
  const colorClearThreshold = 0.12 + specialBonus / 2;
  const timeStopThreshold = 0.24 + specialBonus;

  if (roll < colorClearThreshold) {
    return 'item_color_clear';
  }
  if (roll < timeStopThreshold) {
    return 'item_time_stop';
  }
  const legacyItems: ItemBlockType[] = ['item_bomb', 'item_col_clear', 'item_row_clear'];
  const index = Math.floor(random() * legacyItems.length);
  return legacyItems[index] ?? legacyItems[0];
};

type EffectResult = {
  board: BoardCell[][];
  removed: number;
  clearedCells: ClearedCell[];
  timeStopMs: number;
};

type MatchWave = {
  board: BoardCell[][];
  removed: number;
  clearedCells: ClearedCell[];
};

const pushNewRow = (
  board: BoardCell[][],
  random: () => number,
  score: number,
  itemCooldownMs: number,
  rowsWithoutItem: number,
): { board: BoardCell[][]; itemCooldownMs: number; rowsWithoutItem: number } => {
  const nextBoard = cloneBoard(board);
  const availableColors = getAvailableColors(score);
  const canSpawnItem = score >= ITEM_MIN_SCORE && itemCooldownMs <= 0;
  const boardClearChance = canSpawnItem ? getBoardClearSpawnChance(board) : 0;
  const shouldSpawnBoardClear = boardClearChance > 0 && random() < boardClearChance;
  const itemSpawnChance =
    ITEM_BASE_SPAWN_CHANCE +
    getItemScoreBonusChance(score) +
    (isInDangerState(board) ? ITEM_DANGER_BONUS_CHANCE : 0);
  const shouldForceSpawnItem = !shouldSpawnBoardClear && canSpawnItem && rowsWithoutItem >= ITEM_PITY_ROWS;
  const shouldSpawnRegularItem = shouldForceSpawnItem || (!shouldSpawnBoardClear && canSpawnItem && random() < itemSpawnChance);
  const shouldSpawnItem = shouldSpawnBoardClear || shouldSpawnRegularItem;
  const itemLane = shouldSpawnItem ? Math.floor(random() * LANE_COUNT) : -1;
  const itemType = shouldSpawnBoardClear ? 'item_board_clear' : shouldSpawnRegularItem ? pickRandomItemType(random, board) : null;

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    for (let row = BOARD_ROWS - 1; row >= 1; row -= 1) {
      nextBoard[row][lane] = nextBoard[row - 1][lane];
    }

    if (shouldSpawnItem && lane === itemLane && itemType) {
      nextBoard[0][lane] = itemType;
    } else {
      nextBoard[0][lane] = pickRowColor(board, lane, random, availableColors);
    }
  }

  return {
    board: nextBoard,
    itemCooldownMs: shouldSpawnItem ? ITEM_COOLDOWN_MS : itemCooldownMs,
    rowsWithoutItem: shouldSpawnItem ? 0 : canSpawnItem ? rowsWithoutItem + 1 : 0,
  };
};

const canRemoveBottomMatch = (board: BoardCell[][], lane: number): boolean => {
  const laneHeight = getLaneHeight(board, lane);
  if (laneHeight < MIN_MATCH_COUNT) {
    return false;
  }

  const lastRow = laneHeight - 1;
  const color = board[lastRow][lane];
  if (!isNormalBlock(color)) {
    return false;
  }

  for (let offset = 1; offset < MIN_MATCH_COUNT; offset += 1) {
    if (board[lastRow - offset][lane] !== color) {
      return false;
    }
  }

  return true;
};

const removeBottomMatch = (
  board: BoardCell[][],
  lane: number,
): { board: BoardCell[][]; removed: number; clearedCells: ClearedCell[] } => {
  if (!canRemoveBottomMatch(board, lane)) {
    return { board, removed: 0, clearedCells: [] };
  }

  const nextBoard = cloneBoard(board);
  const lastRow = getLaneHeight(nextBoard, lane) - 1;
  const clearedCells: ClearedCell[] = [];

  for (let offset = 0; offset < MIN_MATCH_COUNT; offset += 1) {
    const row = lastRow - offset;
    const color = nextBoard[row][lane];
    if (color !== null) {
      clearedCells.push({ row, lane, color });
    }
    nextBoard[row][lane] = null;
  }

  return {
    board: nextBoard,
    removed: MIN_MATCH_COUNT,
    clearedCells,
  };
};

const compactBoard = (board: BoardCell[][]): BoardCell[][] => {
  const nextBoard = createEmptyBoard();

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    const filled: BoardCell[] = [];
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      const cell = board[row][lane];
      if (cell !== null) {
        filled.push(cell);
      }
    }

    for (let row = 0; row < filled.length; row += 1) {
      nextBoard[row][lane] = filled[row];
    }
  }

  return nextBoard;
};

const applyItemEffect = (
  board: BoardCell[][],
  lane: number,
  row: number,
  item: ItemBlockType,
  score: number,
  elapsedMs: number,
): EffectResult => {
  const nextBoard = cloneBoard(board);
  let removed = 0;
  const clearedCells: ClearedCell[] = [];
  let timeStopMs = 0;

  const clearCell = (
    targetRow: number,
    targetLane: number,
    meta?: Pick<ClearedCell, 'effect' | 'sequence'>,
  ) => {
    if (targetRow < 0 || targetRow >= BOARD_ROWS || targetLane < 0 || targetLane >= LANE_COUNT) {
      return;
    }
    const cell = nextBoard[targetRow][targetLane];
    if (cell !== null) {
      clearedCells.push({ row: targetRow, lane: targetLane, color: cell, ...meta });
      nextBoard[targetRow][targetLane] = null;
      removed += 1;
    }
  };

  if (item === 'item_bomb') {
    for (let r = row - 1; r <= row + 1; r += 1) {
      for (let l = lane - 1; l <= lane + 1; l += 1) {
        clearCell(r, l, { effect: 'bomb' });
      }
    }
  } else if (item === 'item_col_clear') {
    for (let r = 0; r < BOARD_ROWS; r += 1) {
      clearCell(r, lane, { effect: 'col_clear' });
    }
  } else if (item === 'item_row_clear') {
    for (let l = 0; l < LANE_COUNT; l += 1) {
      clearCell(row, l, { effect: 'row_clear' });
    }
  } else if (item === 'item_color_clear') {
    const targetColor = getColorClearTargetColor(score, elapsedMs);
    const targets: Array<{ row: number; lane: number }> = [];
    clearCell(row, lane, { effect: 'color_clear_source', sequence: 0 });
    for (let targetRow = 0; targetRow < BOARD_ROWS; targetRow += 1) {
      for (let targetLane = 0; targetLane < LANE_COUNT; targetLane += 1) {
        if (nextBoard[targetRow][targetLane] === targetColor) {
          targets.push({ row: targetRow, lane: targetLane });
        }
      }
    }

    targets
      .sort((a, b) => {
        if (a.row !== b.row) {
          return b.row - a.row;
        }
        return a.lane - b.lane;
      })
      .forEach((target, index) => {
        clearCell(target.row, target.lane, { effect: 'color_clear_target', sequence: index });
      });
  } else if (item === 'item_time_stop') {
    clearCell(row, lane, { effect: 'time_stop' });
    timeStopMs = TIME_STOP_MS;
  } else {
    for (let targetRow = 0; targetRow < BOARD_ROWS; targetRow += 1) {
      for (let targetLane = 0; targetLane < LANE_COUNT; targetLane += 1) {
        clearCell(targetRow, targetLane, { effect: 'board_clear' });
      }
    }
  }

  return { board: compactBoard(nextBoard), removed, clearedCells, timeStopMs };
};

const clearBottomMatches = (board: BoardCell[][]): MatchWave => {
  const nextBoard = cloneBoard(board);
  const clearedCells: ClearedCell[] = [];
  let removed = 0;

  for (let lane = 0; lane < LANE_COUNT; lane += 1) {
    const laneHeight = getLaneHeight(nextBoard, lane);
    if (laneHeight < MIN_MATCH_COUNT) {
      continue;
    }

    const lastRow = laneHeight - 1;
    const color = nextBoard[lastRow][lane];
    if (!isNormalBlock(color)) {
      continue;
    }

    const rows: number[] = [];
    for (let row = lastRow; row >= 0; row -= 1) {
      if (nextBoard[row][lane] !== color) {
        break;
      }
      rows.push(row);
    }

    if (rows.length < MIN_MATCH_COUNT) {
      continue;
    }

    rows.forEach((targetRow) => {
      clearedCells.push({ row: targetRow, lane, color, effect: 'match' });
      nextBoard[targetRow][lane] = null;
      removed += 1;
    });
  }

  return {
    board: compactBoard(nextBoard),
    removed,
    clearedCells,
  };
};

const resolveBoardChains = (board: BoardCell[][]): { board: BoardCell[][]; waves: MatchWave[] } => {
  let nextBoard = board;
  const waves: MatchWave[] = [];

  while (true) {
    const wave = clearBottomMatches(nextBoard);
    if (wave.removed === 0) {
      break;
    }
    waves.push({ board: wave.board, removed: wave.removed, clearedCells: wave.clearedCells });
    nextBoard = wave.board;
  }

  return { board: nextBoard, waves };
};

const isComboActive = (state: GameState): boolean => state.combo > 0;

const resetCombo = (state: GameState): GameState => ({
  ...state,
  combo: 0,
  comboMissCount: 0,
  comboExpiresAtMs: 0,
});

const applyResolvedWaves = (
  state: GameState,
  board: BoardCell[][],
  waves: MatchWave[],
): GameState => {
  if (waves.length === 0) {
    return {
      ...state,
      board,
      lastClearedCells: [],
    };
  }

  let nextCombo = isComboActive(state) ? state.combo : 0;
  let scoreGained = 0;
  let removed = 0;

  waves.forEach((wave) => {
    nextCombo += 1;
    scoreGained += wave.removed * SCORE_PER_BLOCK * nextCombo;
    removed += wave.removed;
  });

  return {
    ...state,
    board,
    combo: nextCombo,
    comboMissCount: 0,
    comboExpiresAtMs: state.elapsedMs + COMBO_GRACE_MS,
    bestCombo: Math.max(state.bestCombo, nextCombo),
    removedBlocks: state.removedBlocks + removed,
    score: state.score + scoreGained,
    lastClearedCells: waves.flatMap((wave) => wave.clearedCells),
  };
};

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

  const pushedState: GameState = {
    ...state,
    ...pushNewRow(state.board, random, state.score, state.itemCooldownMs, state.rowsWithoutItem),
    gameOverReason: null,
    lastClearedCells: [],
    lastTriggeredSpecialEffect: null,
    lastTriggeredSpecialEffectId: state.lastTriggeredSpecialEffectId,
  };

  const chained = resolveBoardChains(pushedState.board);
  const nextState = applyResolvedWaves(
    pushedState,
    chained.board,
    chained.waves,
  );

  return nextState;
};

export const forceDropRow = (state: GameState, random: () => number): GameState => {
  if (state.phase !== 'playing' || state.timeStopRemainingMs > 0) {
    return state;
  }

  const nextState: GameState = {
    ...state,
    rowIntervalMs: getRowIntervalByScore(state.score),
    lastClearedCells: [],
  };

  return spawnRow(nextState, random);
};

export const createInitialGameState = (): GameState => ({
  phase: 'playing',
  board: createEmptyBoard(),
  selectedLane: null,
  gameOverReason: null,
  score: 0,
  moveCount: 0,
  combo: 0,
  comboMissCount: 0,
  comboExpiresAtMs: 0,
  bestCombo: 0,
  removedBlocks: 0,
  elapsedMs: 0,
  rowIntervalMs: getRowIntervalByScore(0),
  rowAccumulatorMs: 0,
  itemCooldownMs: 0,
  rowsWithoutItem: 0,
  timeStopRemainingMs: 0,
  lastClearedCells: [],
  lastTriggeredSpecialEffect: null,
  lastTriggeredSpecialEffectId: 0,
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
    itemCooldownMs: 0,
    rowsWithoutItem: 0,
    timeStopRemainingMs: 0,
    gameOverReason: null,
    moveCount: 0,
    lastClearedCells: [],
    lastTriggeredSpecialEffect: null,
    lastTriggeredSpecialEffectId: 0,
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
    itemCooldownMs: Math.max(0, state.itemCooldownMs - deltaMs),
    timeStopRemainingMs: Math.max(0, state.timeStopRemainingMs - deltaMs),
    lastClearedCells: [],
    lastTriggeredSpecialEffect: null,
    lastTriggeredSpecialEffectId: state.lastTriggeredSpecialEffectId,
  };

  if (nextState.timeStopRemainingMs > 0) {
    nextState = {
      ...nextState,
      rowAccumulatorMs: state.rowAccumulatorMs,
    };
  }

  while (
    nextState.timeStopRemainingMs <= 0 &&
    nextState.rowAccumulatorMs >= nextState.rowIntervalMs &&
    nextState.phase === 'playing'
  ) {
    nextState = {
      ...nextState,
      rowAccumulatorMs: nextState.rowAccumulatorMs - nextState.rowIntervalMs,
    };

    nextState = spawnRow(nextState, random);
  }

  return nextState;
};

export const tapLane = (state: GameState, lane: number, random: () => number = Math.random): GameState => {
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

    const topRow = laneHeight - 1;
    const topCell = state.board[topRow][lane];
    if (isTapActivatedItem(topCell)) {
      const effectResult = applyItemEffect(state.board, lane, topRow, topCell, state.score, state.elapsedMs);
      const chained = resolveBoardChains(effectResult.board);
      const totalRemoved = effectResult.removed + chained.waves.reduce((sum, wave) => sum + wave.removed, 0);
      const specialEffectKind = getSpecialEffectKindFromItem(topCell);
      const nextSpecialEffectId = specialEffectKind
        ? state.lastTriggeredSpecialEffectId + 1
        : state.lastTriggeredSpecialEffectId;

      if (totalRemoved === 0) {
        return {
          ...state,
          board: effectResult.board,
          timeStopRemainingMs: Math.max(state.timeStopRemainingMs, effectResult.timeStopMs),
          lastClearedCells: [],
          lastTriggeredSpecialEffect: specialEffectKind,
          lastTriggeredSpecialEffectId: nextSpecialEffectId,
        };
      }

      let comboLevel = isComboActive(state) ? state.combo : 0;
      let scoreGained = 0;
      if (effectResult.removed > 0) {
        comboLevel += 1;
        scoreGained += effectResult.removed * SCORE_PER_BLOCK * comboLevel;
      }
      chained.waves.forEach((wave) => {
        comboLevel += 1;
        scoreGained += wave.removed * SCORE_PER_BLOCK * comboLevel;
      });

      return {
        ...state,
        board: chained.board,
        selectedLane: null,
        moveCount: state.moveCount + 1,
        combo: comboLevel,
        comboMissCount: 0,
        comboExpiresAtMs: state.elapsedMs + COMBO_GRACE_MS,
        bestCombo: Math.max(state.bestCombo, comboLevel),
        removedBlocks: state.removedBlocks + totalRemoved,
        score: state.score + scoreGained,
        timeStopRemainingMs: Math.max(state.timeStopRemainingMs, effectResult.timeStopMs),
        gameOverReason: null,
        lastClearedCells: [...effectResult.clearedCells, ...chained.waves.flatMap((wave) => wave.clearedCells)],
        lastTriggeredSpecialEffect: specialEffectKind,
        lastTriggeredSpecialEffectId: nextSpecialEffectId,
      };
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

  let boardAfterMove = nextBoard;
  let removedByItem = 0;
  let clearedByItem: ClearedCell[] = [];
  let timeStopMs = 0;
  let specialEffectKind: SpecialItemEffectKind | null = null;
  if (isItemBlock(movingBlock)) {
    const itemResult = applyItemEffect(boardAfterMove, lane, targetHeight, movingBlock, state.score, state.elapsedMs);
    boardAfterMove = itemResult.board;
    removedByItem = itemResult.removed;
    clearedByItem = itemResult.clearedCells;
    timeStopMs = itemResult.timeStopMs;
    specialEffectKind = getSpecialEffectKindFromItem(movingBlock);
  }
  const nextSpecialEffectId = specialEffectKind ? state.lastTriggeredSpecialEffectId + 1 : state.lastTriggeredSpecialEffectId;

  const chained = resolveBoardChains(boardAfterMove);
  const chainedRemoved = chained.waves.reduce((sum, wave) => sum + wave.removed, 0);
  const totalRemoved = removedByItem + chainedRemoved;
  const clearedCells = [...clearedByItem, ...chained.waves.flatMap((wave) => wave.clearedCells)];
  const comboActive = isComboActive(state);
  const baseCombo = comboActive ? state.combo : 0;
  const baseMissCount = comboActive ? state.comboMissCount : 0;

  if (totalRemoved === 0) {
    if (baseCombo === 0) {
      return {
        ...state,
        board: boardAfterMove,
        selectedLane: null,
        moveCount: state.moveCount + 1,
        combo: 0,
        comboMissCount: 0,
        comboExpiresAtMs: 0,
        timeStopRemainingMs: Math.max(state.timeStopRemainingMs, timeStopMs),
        gameOverReason: null,
        lastClearedCells: [],
        lastTriggeredSpecialEffect: specialEffectKind,
        lastTriggeredSpecialEffectId: nextSpecialEffectId,
      };
    }

    const nextMissCount = baseMissCount + 1;
    if (nextMissCount > COMBO_MISS_ALLOWANCE) {
      return {
        ...state,
        board: boardAfterMove,
        selectedLane: null,
        moveCount: state.moveCount + 1,
        combo: 0,
        comboMissCount: 0,
        comboExpiresAtMs: 0,
        timeStopRemainingMs: Math.max(state.timeStopRemainingMs, timeStopMs),
        gameOverReason: null,
        lastClearedCells: [],
        lastTriggeredSpecialEffect: specialEffectKind,
        lastTriggeredSpecialEffectId: nextSpecialEffectId,
      };
    }

    return {
      ...state,
      board: boardAfterMove,
      selectedLane: null,
      moveCount: state.moveCount + 1,
      combo: baseCombo,
      comboMissCount: nextMissCount,
      comboExpiresAtMs: state.comboExpiresAtMs,
      timeStopRemainingMs: Math.max(state.timeStopRemainingMs, timeStopMs),
      gameOverReason: null,
      lastClearedCells: [],
      lastTriggeredSpecialEffect: specialEffectKind,
      lastTriggeredSpecialEffectId: nextSpecialEffectId,
    };
  }

  let nextCombo = baseCombo;
  let scoreGained = 0;
  if (removedByItem > 0) {
    nextCombo += 1;
    scoreGained += removedByItem * SCORE_PER_BLOCK * nextCombo;
  }
  chained.waves.forEach((wave) => {
    nextCombo += 1;
    scoreGained += wave.removed * SCORE_PER_BLOCK * nextCombo;
  });

  return {
    ...state,
    board: chained.board,
    selectedLane: null,
    moveCount: state.moveCount + 1,
    combo: nextCombo,
    comboMissCount: 0,
    comboExpiresAtMs: state.elapsedMs + COMBO_GRACE_MS,
    bestCombo: Math.max(state.bestCombo, nextCombo),
    removedBlocks: state.removedBlocks + totalRemoved,
    score: state.score + scoreGained,
    timeStopRemainingMs: Math.max(state.timeStopRemainingMs, timeStopMs),
    gameOverReason: null,
    lastClearedCells: clearedCells,
    lastTriggeredSpecialEffect: specialEffectKind,
    lastTriggeredSpecialEffectId: nextSpecialEffectId,
  };
};

export const activateBoardItem = (state: GameState, row: number, lane: number): GameState => {
  if (state.phase !== 'playing') {
    return state;
  }

  if (row < 0 || row >= BOARD_ROWS || lane < 0 || lane >= LANE_COUNT) {
    return state;
  }

  const cell = state.board[row]?.[lane];
  if (!isTapActivatedItem(cell)) {
    return state;
  }

  const effectResult = applyItemEffect(state.board, lane, row, cell, state.score, state.elapsedMs);
  const chained = resolveBoardChains(effectResult.board);
  const totalRemoved = effectResult.removed + chained.waves.reduce((sum, wave) => sum + wave.removed, 0);
  const specialEffectKind = getSpecialEffectKindFromItem(cell);
  const nextSpecialEffectId = specialEffectKind ? state.lastTriggeredSpecialEffectId + 1 : state.lastTriggeredSpecialEffectId;

  if (totalRemoved === 0) {
    return {
      ...state,
      selectedLane: null,
      board: effectResult.board,
      timeStopRemainingMs: Math.max(state.timeStopRemainingMs, effectResult.timeStopMs),
      lastClearedCells: [],
      lastTriggeredSpecialEffect: specialEffectKind,
      lastTriggeredSpecialEffectId: nextSpecialEffectId,
    };
  }

  let comboLevel = isComboActive(state) ? state.combo : 0;
  let scoreGained = 0;
  if (effectResult.removed > 0) {
    comboLevel += 1;
    scoreGained += effectResult.removed * SCORE_PER_BLOCK * comboLevel;
  }
  chained.waves.forEach((wave) => {
    comboLevel += 1;
    scoreGained += wave.removed * SCORE_PER_BLOCK * comboLevel;
  });

  return {
    ...state,
    board: chained.board,
    selectedLane: null,
    combo: comboLevel,
    comboMissCount: 0,
    comboExpiresAtMs: state.elapsedMs + COMBO_GRACE_MS,
    bestCombo: Math.max(state.bestCombo, comboLevel),
    removedBlocks: state.removedBlocks + totalRemoved,
    score: state.score + scoreGained,
    timeStopRemainingMs: Math.max(state.timeStopRemainingMs, effectResult.timeStopMs),
    gameOverReason: null,
    lastClearedCells: [...effectResult.clearedCells, ...chained.waves.flatMap((wave) => wave.clearedCells)],
    lastTriggeredSpecialEffect: specialEffectKind,
    lastTriggeredSpecialEffectId: nextSpecialEffectId,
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
