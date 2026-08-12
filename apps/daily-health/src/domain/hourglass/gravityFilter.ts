export type Vector3 = {
  x: number;
  y: number;
  z: number;
};

export type GravityFilterOptions = {
  /** 0에 가까울수록 느리고 안정적, 1이면 원본 그대로. */
  smoothing?: number;
  /** 1g에서 이만큼 벗어난 표본은 중력이 아니라 손동작으로 본다. */
  magnitudeTolerance?: number;
};

export type GravityFilterState = {
  options: Required<GravityFilterOptions>;
  value: Vector3 | null;
};

const DEFAULT_OPTIONS: Required<GravityFilterOptions> = {
  smoothing: 0.35,
  magnitudeTolerance: 0.6,
};

export const createGravityFilter = (options: GravityFilterOptions = {}): GravityFilterState => ({
  options: { ...DEFAULT_OPTIONS, ...options },
  value: null,
});

/**
 * expo-sensors의 가속도계는 중력과 손동작을 합쳐서 준다. 저역 통과 필터로
 * 중력 성분만 남겨야 뒤집는 동작 중의 가속도 때문에 방향 판정이 흔들리지 않는다.
 */
export const observeAcceleration = (
  state: GravityFilterState,
  sample: Vector3,
): GravityFilterState => {
  const magnitude = Math.sqrt(sample.x ** 2 + sample.y ** 2 + sample.z ** 2);
  if (!Number.isFinite(magnitude) || magnitude === 0) {
    return state;
  }

  if (state.value === null) {
    return { ...state, value: { x: sample.x, y: sample.y, z: sample.z } };
  }

  if (Math.abs(magnitude - 1) > state.options.magnitudeTolerance) {
    return state;
  }

  const { smoothing } = state.options;
  return {
    ...state,
    value: {
      x: state.value.x + (sample.x - state.value.x) * smoothing,
      y: state.value.y + (sample.y - state.value.y) * smoothing,
      z: state.value.z + (sample.z - state.value.z) * smoothing,
    },
  };
};
