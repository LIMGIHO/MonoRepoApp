import { BLOCK_COLORS } from './gameConstants';
import { NormalBlockColor } from './gameTypes';

export const COLOR_CLEAR_ITEM_CYCLE_MS = 260;

export const getAvailableColorCountByScore = (score: number): number => {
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

export const getAvailableNormalColorsByScore = (score: number): NormalBlockColor[] =>
  BLOCK_COLORS.slice(0, getAvailableColorCountByScore(score));

export const getColorClearTargetColor = (score: number, elapsedMs: number): NormalBlockColor => {
  const colors = getAvailableNormalColorsByScore(score);
  const index = Math.floor(Math.max(0, elapsedMs) / COLOR_CLEAR_ITEM_CYCLE_MS) % colors.length;
  return colors[index] ?? colors[0] ?? BLOCK_COLORS[0];
};
