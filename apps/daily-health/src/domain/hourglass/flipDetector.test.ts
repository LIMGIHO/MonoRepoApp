import { describe, expect, it } from 'vitest';

import { createFlipDetector, observeGravity, type GravitySample } from './flipDetector';

const feed = (
  detector: ReturnType<typeof createFlipDetector>,
  samples: GravitySample[],
) => samples.reduce(
  (acc, sample) => {
    const observation = observeGravity(acc.state, sample);
    return { state: observation.state, triggers: [...acc.triggers, observation.trigger] };
  },
  { state: detector, triggers: [] as (string | null)[] },
);

describe('hourglass flip detector', () => {
  it('emits one face flip only after the new orientation remains stable for 500ms', () => {
    let detector = createFlipDetector();

    detector = observeGravity(detector, { x: 0, y: 0, z: 1, now: 0 }).state;
    detector = observeGravity(detector, { x: 0, y: 0, z: 1, now: 500 }).state;
    detector = observeGravity(detector, { x: 0, y: 0, z: -1, now: 600 }).state;
    const result = observeGravity(detector, { x: 0, y: 0, z: -1, now: 1_100 });

    expect(result.trigger).toBe('face_flip');
  });

  it('uses a shared cooldown so one movement cannot emit two physical starts', () => {
    let detector = createFlipDetector();

    for (const sample of [
      { z: 1, now: 0 },
      { z: 1, now: 500 },
      { z: -1, now: 600 },
      { z: -1, now: 1_100 },
    ]) {
      detector = observeGravity(detector, { x: 0, y: 0, ...sample }).state;
    }

    detector = observeGravity(detector, { x: 0, y: 0, z: 1, now: 1_200 }).state;
    const duringCooldown = observeGravity(detector, { x: 0, y: 0, z: 1, now: 1_700 });

    expect(duringCooldown.trigger).toBeNull();
    expect(observeGravity(duringCooldown.state, { x: 0, y: 0, z: 1, now: 2_100 }).trigger)
      .toBe('face_flip');
  });

  it('distinguishes vertical inversion and honours independently disabled inputs', () => {
    let detector = createFlipDetector({ faceFlipEnabled: false });

    detector = observeGravity(detector, { x: 0, y: 1, z: 0, now: 0 }).state;
    detector = observeGravity(detector, { x: 0, y: 1, z: 0, now: 500 }).state;
    detector = observeGravity(detector, { x: 0, y: -1, z: 0, now: 600 }).state;

    expect(observeGravity(detector, { x: 0, y: -1, z: 0, now: 1_100 }).trigger)
      .toBe('vertical_inversion');
  });

  it('detects vertical inversion while the phone is held tilted back, not perfectly upright', () => {
    // 사용자가 손에 들고 보는 각도(수직에서 약 50도 기울임): y와 z가 모두 축을 독점하지 못한다.
    const detector = createFlipDetector({ faceFlipEnabled: false });
    const tiltedUpright = { x: 0, y: 0.64, z: 0.77 };
    const tiltedUpsideDown = { x: 0, y: -0.64, z: 0.77 };

    const { triggers } = feed(detector, [
      { ...tiltedUpright, now: 0 },
      { ...tiltedUpright, now: 500 },
      { ...tiltedUpsideDown, now: 600 },
      { ...tiltedUpsideDown, now: 1_100 },
    ]);

    expect(triggers).toEqual([null, null, null, 'vertical_inversion']);
  });

  it('treats a landscape hold as neither upright nor upside down', () => {
    const detector = createFlipDetector({ faceFlipEnabled: false });

    const { triggers } = feed(detector, [
      { x: 0, y: 1, z: 0, now: 0 },
      { x: 1, y: 0, z: 0, now: 200 },
      { x: 1, y: 0, z: 0, now: 900 },
      { x: 1, y: 0, z: 0, now: 1_600 },
    ]);

    expect(triggers).toEqual([null, null, null, null]);
  });

  it('still reports the inversion when the rotation rests in landscape on the way', () => {
    const detector = createFlipDetector({ faceFlipEnabled: false });

    const { triggers } = feed(detector, [
      { x: 0, y: 1, z: 0, now: 0 },
      { x: 0, y: 1, z: 0, now: 500 },
      { x: 1, y: 0, z: 0, now: 700 },
      { x: 1, y: 0, z: 0, now: 1_500 },
      { x: 0, y: -1, z: 0, now: 1_700 },
      { x: 0, y: -1, z: 0, now: 2_300 },
    ]);

    expect(triggers.filter(Boolean)).toEqual(['vertical_inversion']);
  });

  it('emits a single trigger when one motion inverts both axes at once', () => {
    const detector = createFlipDetector();
    // 세워 든 기기를 앞으로 넘기면 z와 y가 함께 뒤집힌다.
    const { triggers } = feed(detector, [
      { x: 0, y: 0.7, z: 0.7, now: 0 },
      { x: 0, y: 0.7, z: 0.7, now: 500 },
      { x: 0, y: -0.7, z: -0.7, now: 600 },
      { x: 0, y: -0.7, z: -0.7, now: 1_100 },
      { x: 0, y: -0.7, z: -0.7, now: 1_700 },
    ]);

    expect(triggers.filter(Boolean)).toHaveLength(1);
  });

  it('keeps tracking a disabled axis without emitting or burning the cooldown', () => {
    const detector = createFlipDetector({ verticalInversionEnabled: false });

    const { state, triggers } = feed(detector, [
      { x: 0, y: 1, z: 0, now: 0 },
      { x: 0, y: 1, z: 0, now: 500 },
      { x: 0, y: -1, z: 0, now: 600 },
      { x: 0, y: -1, z: 0, now: 1_100 },
    ]);

    expect(triggers.filter(Boolean)).toEqual([]);
    expect(state.lastTriggeredAt).toBeNull();

    // 비활성 축이 쿨다운을 잡아먹지 않았으므로 앞뒤 뒤집기는 곧바로 인식된다.
    const afterFace = feed(state, [
      { x: 0, y: 0, z: 1, now: 1_200 },
      { x: 0, y: 0, z: 1, now: 1_800 },
      { x: 0, y: 0, z: -1, now: 1_900 },
      { x: 0, y: 0, z: -1, now: 2_500 },
    ]);

    expect(afterFace.triggers.filter(Boolean)).toEqual(['face_flip']);
  });

  it('counts the first inversion after the device has only ever lain flat', () => {
    // 평평히 둔 기기는 y가 0이라 상하 기준이 잡히지 않는다. 기준이 없다는 이유로
    // 첫 뒤집기를 기준 설정에만 써버리면 사용자는 두 번 돌려야 한다.
    const detector = createFlipDetector({ faceFlipEnabled: false });

    const { triggers } = feed(detector, [
      { x: 0, y: 0, z: 1, now: 0 },
      { x: 0, y: 0, z: 1, now: 500 },
      { x: 0, y: -0.85, z: 0.5, now: 600 },
      { x: 0, y: -0.85, z: 0.5, now: 1_200 },
    ]);

    expect(triggers.filter(Boolean)).toEqual(['vertical_inversion']);
  });

  it('ignores a zero-magnitude reading instead of clearing the known orientation', () => {
    const detector = createFlipDetector();

    const { state } = feed(detector, [
      { x: 0, y: 0, z: 1, now: 0 },
      { x: 0, y: 0, z: 1, now: 500 },
      { x: 0, y: 0, z: 0, now: 600 },
    ]);

    expect(state.face.stable).toBe('face_up');
  });
});
