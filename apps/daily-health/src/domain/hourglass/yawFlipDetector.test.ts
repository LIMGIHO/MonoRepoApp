import { describe, expect, it } from 'vitest';

import { createYawFlipDetector, observeYaw, type YawSample } from './yawFlipDetector';

const DEG = Math.PI / 180;

const feed = (
  detector: ReturnType<typeof createYawFlipDetector>,
  samples: YawSample[],
) => samples.reduce(
  (acc, sample) => {
    const observation = observeYaw(acc.state, sample);
    return { state: observation.state, triggers: [...acc.triggers, observation.trigger] };
  },
  { state: detector, triggers: [] as (string | null)[] },
);

/** 평평히 둔 채 초당 rateDeg 속도로 회전시키는 표본을 만든다. */
const spin = (from: number, durationMs: number, rateDeg: number, flatness = 1): YawSample[] => {
  const samples: YawSample[] = [];
  for (let elapsed = 100; elapsed <= durationMs; elapsed += 100) {
    samples.push({ rotationRateZ: rateDeg * DEG, flatness, now: from + elapsed });
  }
  return samples;
};

const rest = (from: number, durationMs: number, flatness = 1): YawSample[] =>
  spin(from, durationMs, 0, flatness);

describe('hourglass yaw flip detector', () => {
  it('reports an inversion after a flat half turn settles', () => {
    const detector = createYawFlipDetector();

    const { triggers } = feed(detector, [
      ...rest(0, 300),
      ...spin(300, 1_000, 180),
      ...rest(1_300, 600),
    ]);

    expect(triggers.filter(Boolean)).toEqual(['vertical_inversion']);
  });

  it('waits for the turn to finish instead of firing mid-rotation', () => {
    const detector = createYawFlipDetector();

    const { triggers } = feed(detector, spin(0, 1_000, 180));

    expect(triggers.filter(Boolean)).toEqual([]);
  });

  it('ignores a small nudge that never reaches a half turn', () => {
    const detector = createYawFlipDetector();

    const { triggers } = feed(detector, [
      ...spin(0, 500, 90),
      ...rest(500, 800),
    ]);

    expect(triggers.filter(Boolean)).toEqual([]);
  });

  it('counts a half turn in either direction', () => {
    const detector = createYawFlipDetector();

    const { triggers } = feed(detector, [
      ...spin(0, 1_000, -180),
      ...rest(1_000, 600),
    ]);

    expect(triggers.filter(Boolean)).toEqual(['vertical_inversion']);
  });

  it('does not accumulate rotation while the device is held upright', () => {
    const detector = createYawFlipDetector();

    const { triggers } = feed(detector, [
      ...spin(0, 1_000, 180, 0.1),
      ...rest(1_000, 600, 0.1),
    ]);

    expect(triggers.filter(Boolean)).toEqual([]);
  });

  it('discards slow sensor drift while the device rests', () => {
    const detector = createYawFlipDetector();

    // 자이로 바이어스 수준의 미세한 회전은 아무리 오래 쌓여도 뒤집기가 아니다.
    const { triggers } = feed(detector, spin(0, 60_000, 4));

    expect(triggers.filter(Boolean)).toEqual([]);
  });

  it('needs a fresh turn after one inversion instead of firing twice', () => {
    const detector = createYawFlipDetector();

    const { triggers } = feed(detector, [
      ...spin(0, 1_000, 180),
      ...rest(1_000, 800),
      ...rest(1_800, 2_000),
    ]);

    expect(triggers.filter(Boolean)).toEqual(['vertical_inversion']);
  });
});
