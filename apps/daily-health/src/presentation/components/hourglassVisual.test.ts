import { describe, expect, it } from 'vitest';

import { getSandGeometry, getSandProgress } from './hourglassSand';

describe('getSandProgress', () => {
  it('converts remaining time into clamped top and bottom sand amounts', () => {
    expect(getSandProgress(180_000, 180_000)).toEqual({ top: 1, bottom: 0 });
    expect(getSandProgress(90_000, 180_000)).toEqual({ top: 0.5, bottom: 0.5 });
    expect(getSandProgress(-1, 180_000)).toEqual({ top: 0, bottom: 1 });
  });

  it('moves both sand surfaces in proportion to the actual remaining time', () => {
    expect(getSandGeometry(180_000, 180_000, true)).toMatchObject({
      topSurfaceY: 48,
      bottomSurfaceY: 248,
      streamVisible: true,
    });
    expect(getSandGeometry(90_000, 180_000, true)).toMatchObject({
      topSurfaceY: 88,
      bottomSurfaceY: 208,
      streamVisible: true,
    });
    expect(getSandGeometry(0, 180_000, true)).toMatchObject({
      topSurfaceY: 128,
      bottomSurfaceY: 168,
      streamVisible: false,
    });
  });

  it('shows falling grains only while the timer is running', () => {
    expect(getSandGeometry(90_000, 180_000, false).streamVisible).toBe(false);
  });
});
