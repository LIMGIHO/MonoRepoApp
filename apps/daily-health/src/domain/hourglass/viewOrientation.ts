/** 중력의 y 성분이 이만큼이면 위아래를 확정할 수 있다(수평에서 27도 이상 세움). */
export const VERTICAL_DECISIVE = 0.45;

export type InversionInput = {
  /** 정규화된 중력의 y 성분. */
  normalizedY: number;
  /** 지금 화면이 뒤집혀 있는지. */
  current: boolean;
  /** 이번 표본에서 상하 반전이 감지됐는지. */
  verticalFlipTriggered?: boolean;
};

/**
 * 뒤집기 이벤트만으로 화면 방향을 토글하면, 빠르게 두 번 움직여 이벤트 하나를
 * 놓쳤을 때 폰과 화면이 영영 어긋난다. 중력이 위아래를 아는 자세에서는 중력을
 * 정답으로 삼아 매 표본마다 스스로 바로잡는다.
 *
 * 토글은 중력이 답을 모르는 구간(바닥에 평평히 둔 상태)에서만 쓴다.
 */
export const resolveInversion = ({
  normalizedY,
  current,
  verticalFlipTriggered = false,
}: InversionInput): boolean => {
  if (normalizedY >= VERTICAL_DECISIVE) {
    return false;
  }
  if (normalizedY <= -VERTICAL_DECISIVE) {
    return true;
  }
  return verticalFlipTriggered ? !current : current;
};
