export type NormalBlockColor = 'red' | 'blue' | 'yellow' | 'green' | 'orange' | 'purple' | 'white';
export type ItemBlockType = 'item_bomb' | 'item_col_clear' | 'item_row_clear';
export type BlockColor = NormalBlockColor | ItemBlockType;
export type BoardCell = BlockColor | null;
export type GamePhase = 'playing' | 'paused' | 'game_over';
export type GameOverReason = 'danger_line';

export interface GameState {
  phase: GamePhase;
  board: BoardCell[][];
  selectedLane: number | null;
  gameOverReason: GameOverReason | null;
  score: number;
  combo: number;
  comboMissCount: number;
  comboExpiresAtMs: number;
  bestCombo: number;
  removedBlocks: number;
  elapsedMs: number;
  rowIntervalMs: number;
  rowAccumulatorMs: number;
  itemCooldownMs: number;
}
