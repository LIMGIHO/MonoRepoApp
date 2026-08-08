export const DEFAULT_BOTTOM_CONTENT_SPACING = 16;

/**
 * Keeps the requested visual spacing while adding enough room for Android's
 * navigation buttons/gesture handle or iOS's home indicator.
 */
export const getBottomContentPadding = (
  basePadding: number,
  bottomInset: number,
  minimumSpacing = DEFAULT_BOTTOM_CONTENT_SPACING,
): number => Math.max(basePadding, bottomInset, minimumSpacing);
