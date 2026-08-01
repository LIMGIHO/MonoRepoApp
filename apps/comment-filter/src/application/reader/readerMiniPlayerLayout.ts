const DEFAULT_BOTTOM_OFFSET = 18;
const SAFE_AREA_GAP = 12;

export function getMiniPlayerBottomOffset(safeAreaBottom: number): number {
  return Math.max(DEFAULT_BOTTOM_OFFSET, safeAreaBottom + SAFE_AREA_GAP);
}
