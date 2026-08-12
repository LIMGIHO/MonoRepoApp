import { describe, expect, it } from 'vitest';

import { createGravityFilter, observeAcceleration } from './gravityFilter';

describe('hourglass gravity filter', () => {
  it('adopts the first usable reading as the starting gravity estimate', () => {
    const filter = observeAcceleration(createGravityFilter(), { x: 0, y: 0, z: 1 });

    expect(filter.value).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('ignores readings dominated by hand motion instead of gravity', () => {
    const settled = observeAcceleration(createGravityFilter(), { x: 0, y: 0, z: 1 });
    // 뒤집는 순간의 가속도는 1g에서 크게 벗어난다.
    const jolted = observeAcceleration(settled, { x: 1.8, y: -2.2, z: 0.4 });

    expect(jolted.value).toEqual({ x: 0, y: 0, z: 1 });
  });

  it('converges on a new resting orientation within a few samples', () => {
    let filter = observeAcceleration(createGravityFilter(), { x: 0, y: 0, z: 1 });

    for (let i = 0; i < 6; i += 1) {
      filter = observeAcceleration(filter, { x: 0, y: 0, z: -1 });
    }

    expect(filter.value?.z).toBeLessThan(-0.45);
  });

  it('does not let a single noisy sample swing the estimate across the threshold', () => {
    let filter = observeAcceleration(createGravityFilter(), { x: 0, y: 1, z: 0 });
    filter = observeAcceleration(filter, { x: 0, y: -1, z: 0 });

    expect(filter.value?.y).toBeGreaterThan(0);
  });

  it('rejects an unusable zero reading', () => {
    const filter = observeAcceleration(createGravityFilter(), { x: 0, y: 0, z: 0 });

    expect(filter.value).toBeNull();
  });
});
