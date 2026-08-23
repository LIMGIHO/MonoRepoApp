import type { SetCircleLayout } from './types';

const COLUMNS = 5;

/** 원형 버튼 사이 간격. */
export const CIRCLE_GAP = 4;

const MIN_CIRCLE_SIZE = 40;

/** onLayout 실측 전 첫 프레임에 쓰는 값. 깜빡임만 피하면 되므로 폭 계산이 필요 없다. */
export const FALLBACK_SET_CIRCLE_LAYOUT: SetCircleLayout = { columns: COLUMNS, gap: CIRCLE_GAP, circleSize: 50 };

/**
 * 세트 그리드가 실제로 차지하는 폭(onLayout 실측값)을 5등분해 원형 크기를 정한다.
 *
 * 폭을 미리 추측해서 계산하던 이전 방식은 컨테이너·카드 패딩, 원판 패널 유무,
 * 폰트 렌더링 차이를 전부 손으로 맞춰야 했고 기기마다 어긋났다. 실측값을
 * 그대로 나누면 그런 가정이 하나도 필요 없다 — 기기 폭이 뭐든, 원판 패널이
 * 있든 없든 항상 정확히 5개가 들어간다.
 *
 * 아직 첫 레이아웃 측정 전(null)이면 화면 깜빡임을 피하기 위해 폴백 값을 쓴다.
 */
export const resolveMeasuredSetCircleLayout = (
  measuredGridWidth: number | null,
  fallback: SetCircleLayout
): SetCircleLayout => {
  if (measuredGridWidth === null) return fallback;

  const circleSize = Math.max(MIN_CIRCLE_SIZE, Math.floor(measuredGridWidth / COLUMNS) - CIRCLE_GAP);
  return { columns: COLUMNS, gap: CIRCLE_GAP, circleSize };
};
