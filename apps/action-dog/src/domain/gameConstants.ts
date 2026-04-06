import { BlockColor, NormalBlockColor } from './gameTypes';

export const LANE_COUNT = 3;
export const BOARD_ROWS = 12;
export const START_ROWS = 4;
export const MIN_MATCH_COUNT = 3;

export const ROW_GENERATE_INTERVAL_MS = 4_000;

export const SCORE_PER_BLOCK = 1_000;

export const BLOCK_COLORS: NormalBlockColor[] = [
  'red',
  'blue',
  'yellow',
  'green',
  'orange',
  'purple',
  'white',
];

export const BLOCK_COLOR_HEX: Record<BlockColor, string> = {
  red: '#ff4545',
  blue: '#33b2ff',
  yellow: '#ffe23d',
  green: '#6fe44f',
  orange: '#ff9718',
  purple: '#bf33ff',
  white: '#dbdbdb',
  item_bomb: '#ff6f61',
  item_col_clear: '#49b8ff',
  item_row_clear: '#ffd24a',
  item_color_clear: '#ff68d2',
  item_time_stop: '#7f86ff',
  item_board_clear: '#ff7b8a',
};

export const BLOCK_ACCENT_HEX: Record<BlockColor, string> = {
  red: '#ff8686',
  blue: '#8ddbff',
  yellow: '#fff49c',
  green: '#b9ffa5',
  orange: '#ffc271',
  purple: '#e9a6ff',
  white: '#f5f5f5',
  item_bomb: '#ffb1aa',
  item_col_clear: '#b9e7ff',
  item_row_clear: '#ffeaa1',
  item_color_clear: '#ffb5ef',
  item_time_stop: '#c7caff',
  item_board_clear: '#ffd0d6',
};

export const BLOCK_BORDER_HEX: Record<BlockColor, string> = {
  red: '#a72323',
  blue: '#186ea5',
  yellow: '#b38a00',
  green: '#2f8d1d',
  orange: '#a95a00',
  purple: '#6d1b99',
  white: '#8f8f8f',
  item_bomb: '#9c2f26',
  item_col_clear: '#206f9c',
  item_row_clear: '#9e7500',
  item_color_clear: '#9f327b',
  item_time_stop: '#3941b4',
  item_board_clear: '#b43e52',
};
