export const getSandProgress = (remainingMs: number, plannedDurationMs: number) => {
  const top = plannedDurationMs <= 0
    ? 1
    : Math.min(1, Math.max(0, remainingMs / plannedDurationMs));

  return { top, bottom: 1 - top };
};

export type HourglassSandGeometry = {
  top: number;
  bottom: number;
  topSurfaceY: number;
  bottomSurfaceY: number;
  moundPeakY: number;
  moundHalfWidth: number;
  streamVisible: boolean;
};

const TOP_FULL_Y = 48;
const TOP_EMPTY_Y = 128;
const BOTTOM_EMPTY_Y = 248;
const BOTTOM_FULL_Y = 168;

export const getSandGeometry = (
  remainingMs: number,
  plannedDurationMs: number,
  isRunning: boolean,
): HourglassSandGeometry => {
  const { top, bottom } = getSandProgress(remainingMs, plannedDurationMs);
  const topSurfaceY = TOP_FULL_Y + (TOP_EMPTY_Y - TOP_FULL_Y) * (1 - top);
  const bottomSurfaceY = BOTTOM_EMPTY_Y - (BOTTOM_EMPTY_Y - BOTTOM_FULL_Y) * bottom;

  return {
    top,
    bottom,
    topSurfaceY,
    bottomSurfaceY,
    moundPeakY: bottomSurfaceY - Math.min(20, bottom * 30),
    moundHalfWidth: 10 + bottom * 68,
    streamVisible: isRunning && top > 0 && bottom < 1,
  };
};
