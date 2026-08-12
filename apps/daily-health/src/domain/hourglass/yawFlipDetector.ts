import type { FlipTrigger } from './flipDetector';

export type YawFlipDetectorOptions = {
  /** 뒤집기로 볼 최소 누적 회전각(도). */
  rotationThresholdDeg?: number;
  /** 이 속도 아래면 회전이 멈춘 것으로 본다(도/초). */
  settleRateDegPerSec?: number;
  /** 멈춘 상태가 이만큼 유지되면 동작이 끝난 것으로 본다. */
  settleMs?: number;
  /** 중력의 z 성분이 이 값을 넘어야 '평평하게 놓임'으로 본다. */
  flatnessThreshold?: number;
  cooldownMs?: number;
};

export type YawFlipDetectorState = {
  options: Required<YawFlipDetectorOptions>;
  accumulatedDeg: number;
  reachedHalfTurn: boolean;
  calmSince: number | null;
  lastSampleAt: number | null;
  lastTriggeredAt: number | null;
};

export type YawSample = {
  /** 화면 법선(z) 축 회전 속도, rad/s. */
  rotationRateZ: number;
  /** 정규화된 중력의 z 성분 절댓값(0~1). */
  flatness: number;
  now: number;
};

export type YawObservation = {
  state: YawFlipDetectorState;
  trigger: FlipTrigger | null;
};

const DEFAULT_OPTIONS: Required<YawFlipDetectorOptions> = {
  rotationThresholdDeg: 150,
  settleRateDegPerSec: 12,
  settleMs: 350,
  flatnessThreshold: 0.8,
  cooldownMs: 1_000,
};

const MAX_SAMPLE_GAP_SECONDS = 0.5;
const RAD_TO_DEG = 180 / Math.PI;

export const createYawFlipDetector = (
  options: YawFlipDetectorOptions = {},
): YawFlipDetectorState => ({
  options: { ...DEFAULT_OPTIONS, ...options },
  accumulatedDeg: 0,
  reachedHalfTurn: false,
  calmSince: null,
  lastSampleAt: null,
  lastTriggeredAt: null,
});

const cleared = (state: YawFlipDetectorState, now: number): YawFlipDetectorState => ({
  ...state,
  accumulatedDeg: 0,
  reachedHalfTurn: false,
  calmSince: null,
  lastSampleAt: now,
});

/**
 * 책상에 평평히 둔 기기를 제자리에서 반 바퀴 돌리는 동작은 중력 방향이 전혀
 * 바뀌지 않아 가속도계로는 볼 수 없다. 화면 축 회전 속도를 적분해서 반 바퀴를
 * 채우고 손을 뗀 순간을 뒤집기로 판정한다.
 */
export const observeYaw = (
  state: YawFlipDetectorState,
  sample: YawSample,
): YawObservation => {
  if (!Number.isFinite(sample.rotationRateZ) || !Number.isFinite(sample.flatness)) {
    return { state, trigger: null };
  }

  // 세워 든 기기의 회전은 가속도계 쪽 상하 반전이 담당한다.
  if (sample.flatness < state.options.flatnessThreshold) {
    return { state: cleared(state, sample.now), trigger: null };
  }

  const elapsedSeconds = state.lastSampleAt === null
    ? 0
    : Math.min(MAX_SAMPLE_GAP_SECONDS, Math.max(0, (sample.now - state.lastSampleAt) / 1_000));
  const rateDeg = sample.rotationRateZ * RAD_TO_DEG;
  const accumulatedDeg = state.accumulatedDeg + rateDeg * elapsedSeconds;
  const reachedHalfTurn = state.reachedHalfTurn
    || Math.abs(accumulatedDeg) >= state.options.rotationThresholdDeg;

  if (Math.abs(rateDeg) >= state.options.settleRateDegPerSec) {
    return {
      state: {
        ...state,
        accumulatedDeg,
        reachedHalfTurn,
        calmSince: null,
        lastSampleAt: sample.now,
      },
      trigger: null,
    };
  }

  const calmSince = state.calmSince ?? sample.now;
  if (sample.now - calmSince < state.options.settleMs) {
    return {
      state: {
        ...state,
        accumulatedDeg,
        reachedHalfTurn,
        calmSince,
        lastSampleAt: sample.now,
      },
      trigger: null,
    };
  }

  // 멈춰 있는 동안 쌓이는 값은 센서 드리프트이므로 매번 털어낸다.
  const withinCooldown = state.lastTriggeredAt !== null
    && sample.now - state.lastTriggeredAt < state.options.cooldownMs;
  const trigger: FlipTrigger | null = reachedHalfTurn && !withinCooldown
    ? 'vertical_inversion'
    : null;

  return {
    state: {
      ...cleared(state, sample.now),
      lastTriggeredAt: trigger === null ? state.lastTriggeredAt : sample.now,
    },
    trigger,
  };
};
