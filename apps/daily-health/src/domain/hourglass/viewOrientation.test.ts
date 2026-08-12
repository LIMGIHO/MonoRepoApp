import { describe, expect, it } from 'vitest';

import { resolveInversion } from './viewOrientation';

describe('resolveInversion', () => {
  it('follows gravity whenever the up axis is clear', () => {
    expect(resolveInversion({ normalizedY: 0.9, current: true })).toBe(false);
    expect(resolveInversion({ normalizedY: -0.9, current: false })).toBe(true);
  });

  it('still follows gravity for a phone held at a reading angle', () => {
    // 수평에서 45도쯤 눕혀 들어도 위아래는 분명하다.
    expect(resolveInversion({ normalizedY: 0.7, current: true })).toBe(false);
    expect(resolveInversion({ normalizedY: -0.7, current: false })).toBe(true);
  });

  it('recovers when a quick double flip loses one trigger', () => {
    // 두 번 뒤집어 제자리로 왔는데 이벤트는 한 번만 잡힌 상황.
    const afterMissedTrigger = resolveInversion({
      normalizedY: 0.05, current: false, verticalFlipTriggered: true,
    });
    expect(afterMissedTrigger).toBe(true);

    // 손에 들어 각도가 생기는 순간 중력이 바로잡는다.
    expect(resolveInversion({ normalizedY: 0.8, current: afterMissedTrigger })).toBe(false);
  });

  it('lets the flip toggle decide only while the phone lies flat', () => {
    expect(resolveInversion({ normalizedY: 0, current: false, verticalFlipTriggered: true })).toBe(true);
    expect(resolveInversion({ normalizedY: 0, current: true, verticalFlipTriggered: true })).toBe(false);
  });

  it('keeps the last answer when nothing new is known', () => {
    expect(resolveInversion({ normalizedY: 0.1, current: true })).toBe(true);
    expect(resolveInversion({ normalizedY: 0.1, current: false })).toBe(false);
  });

  it('does not let a flat-lying flip trigger fight a decisive gravity reading', () => {
    // 세워 든 채로 뒤집기가 잡히면 중력이 이미 정답을 알고 있다.
    expect(resolveInversion({ normalizedY: -0.9, current: true, verticalFlipTriggered: true })).toBe(true);
  });
});
