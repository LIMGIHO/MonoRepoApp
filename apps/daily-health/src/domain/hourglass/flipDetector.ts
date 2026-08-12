import type { HourglassStartTrigger } from './history';

export type FaceOrientation = 'face_up' | 'face_down';
export type VerticalOrientation = 'upright' | 'upside_down';

export type FlipDetectorOptions = {
  faceFlipEnabled?: boolean;
  verticalInversionEnabled?: boolean;
  stabilityMs?: number;
  cooldownMs?: number;
  /** 화면이 위/아래를 향한다고 볼 최소 중력 z 성분(1g 대비 비율). */
  faceThreshold?: number;
  /** 위/아래가 뒤집혔다고 볼 최소 중력 y 성분(1g 대비 비율). */
  verticalThreshold?: number;
};

export type AxisState<T extends string> = {
  stable: T | null;
  candidate: T | null;
  candidateSince: number | null;
};

export type FlipDetectorState = {
  options: Required<FlipDetectorOptions>;
  face: AxisState<FaceOrientation>;
  vertical: AxisState<VerticalOrientation>;
  lastTriggeredAt: number | null;
};

export type GravitySample = {
  x: number;
  y: number;
  z: number;
  now: number;
};

export type FlipTrigger = Extract<HourglassStartTrigger, 'face_flip' | 'vertical_inversion'>;

export type FlipObservation = {
  state: FlipDetectorState;
  trigger: FlipTrigger | null;
};

const DEFAULT_OPTIONS: Required<FlipDetectorOptions> = {
  faceFlipEnabled: true,
  verticalInversionEnabled: true,
  stabilityMs: 500,
  cooldownMs: 1_000,
  // 앞뒤는 화면을 확실히 엎어야 인정한다(수평에서 53도 이내).
  faceThreshold: 0.6,
  // 상하는 0.45g면 수직에서 63도까지 기울여 들어도 가릴 수 있다.
  verticalThreshold: 0.45,
};

const emptyAxis = <T extends string>(): AxisState<T> => ({
  stable: null,
  candidate: null,
  candidateSince: null,
});

/**
 * 축 하나를 부호로만 판정한다. 다른 축이 더 크더라도 이 축의 성분이 충분히
 * 뚜렷하면 방향을 확정하므로, 기기를 비스듬히 들고 있어도 앞뒤와 상하를
 * 서로 독립적으로 읽을 수 있다.
 */
const readAxis = <T extends string>(
  normalized: number,
  threshold: number,
  positive: T,
  negative: T,
): T | null => {
  if (normalized >= threshold) {
    return positive;
  }
  if (normalized <= -threshold) {
    return negative;
  }
  return null;
};

type AxisAdvance<T extends string> = {
  next: AxisState<T>;
  from: T | null;
  to: T | null;
};

const advanceAxis = <T extends string>(
  axis: AxisState<T>,
  reading: T | null,
  now: number,
  stabilityMs: number,
): AxisAdvance<T> => {
  // 판정 불가(가로 파지, 모서리로 세움 등)는 전이 구간으로 보고 마지막 기준을 지킨다.
  if (reading === null || reading === axis.stable) {
    return {
      next: { ...axis, candidate: null, candidateSince: null },
      from: null,
      to: null,
    };
  }

  if (reading !== axis.candidate) {
    return {
      next: { ...axis, candidate: reading, candidateSince: now },
      from: null,
      to: null,
    };
  }

  if (axis.candidateSince === null || now - axis.candidateSince < stabilityMs) {
    return { next: axis, from: null, to: null };
  }

  return {
    next: { stable: reading, candidate: null, candidateSince: null },
    from: axis.stable,
    to: reading,
  };
};

export const createFlipDetector = (options: FlipDetectorOptions = {}): FlipDetectorState => ({
  options: { ...DEFAULT_OPTIONS, ...options },
  face: emptyAxis<FaceOrientation>(),
  // 평평히 놓인 기기는 y가 0이라 상하 기준이 잡히지 않는다. 쉬고 있는 기기는
  // 뒤집혀 있지 않다고 보고 시작해야 첫 뒤집기부터 뒤집기로 센다.
  vertical: { ...emptyAxis<VerticalOrientation>(), stable: 'upright' },
  lastTriggeredAt: null,
});

export const observeGravity = (
  state: FlipDetectorState,
  sample: GravitySample,
): FlipObservation => {
  const magnitude = Math.sqrt(sample.x ** 2 + sample.y ** 2 + sample.z ** 2);
  if (!Number.isFinite(magnitude) || magnitude === 0) {
    return { state, trigger: null };
  }

  const { faceThreshold, verticalThreshold, stabilityMs, cooldownMs } = state.options;
  const face = advanceAxis(
    state.face,
    readAxis(sample.z / magnitude, faceThreshold, 'face_up', 'face_down'),
    sample.now,
    stabilityMs,
  );
  const vertical = advanceAxis(
    state.vertical,
    readAxis(sample.y / magnitude, verticalThreshold, 'upright', 'upside_down'),
    sample.now,
    stabilityMs,
  );

  // 기준 방향이 처음 잡히는 순간(from === null)은 뒤집기가 아니다.
  const faceFlipped = Boolean(face.from && face.to);
  const verticalFlipped = Boolean(vertical.from && vertical.to);
  const trigger: FlipTrigger | null = faceFlipped && state.options.faceFlipEnabled
    ? 'face_flip'
    : verticalFlipped && state.options.verticalInversionEnabled
      ? 'vertical_inversion'
      : null;

  // 한 번의 물리 동작이 두 축을 함께 뒤집어도 시작은 한 번만 일어나야 한다.
  if (trigger !== null) {
    const withinCooldown = state.lastTriggeredAt !== null
      && sample.now - state.lastTriggeredAt < cooldownMs;

    if (withinCooldown) {
      return { state, trigger: null };
    }
  }

  return {
    state: {
      ...state,
      face: face.next,
      vertical: vertical.next,
      lastTriggeredAt: trigger === null ? state.lastTriggeredAt : sample.now,
    },
    trigger,
  };
};
