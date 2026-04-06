export type NormalBlockColor = 'red' | 'blue' | 'yellow' | 'green' | 'orange' | 'purple' | 'white';
export type ItemBlockType =
  | 'item_bomb'
  | 'item_col_clear'
  | 'item_row_clear'
  | 'item_color_clear'
  | 'item_time_stop'
  | 'item_board_clear';
export type BlockColor = NormalBlockColor | ItemBlockType;
export type BoardCell = BlockColor | null;
export type GamePhase = 'playing' | 'paused' | 'game_over';
export type GameOverReason = 'danger_line';
export type SpecialItemEffectKind = 'time_stop' | 'color_clear' | 'board_clear';

export interface ClearedCell {
  row: number;
  lane: number;
  color: BlockColor;
  effect?:
    | 'match'
    | 'bomb'
    | 'col_clear'
    | 'row_clear'
    | 'color_clear_source'
    | 'color_clear_target'
    | 'time_stop'
    | 'board_clear';
  sequence?: number;
}

export interface GameState {
  phase: GamePhase;
  board: BoardCell[][];
  selectedLane: number | null;
  gameOverReason: GameOverReason | null;
  score: number;
  moveCount: number;
  combo: number;
  comboMissCount: number;
  comboExpiresAtMs: number;
  bestCombo: number;
  removedBlocks: number;
  elapsedMs: number;
  rowIntervalMs: number;
  rowAccumulatorMs: number;
  itemCooldownMs: number;
  rowsWithoutItem: number;
  timeStopRemainingMs: number;
  lastClearedCells: ClearedCell[];
  lastTriggeredSpecialEffect: SpecialItemEffectKind | null;
  lastTriggeredSpecialEffectId: number;
}
