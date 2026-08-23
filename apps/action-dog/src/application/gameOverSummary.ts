// 게임오버 화면에서 "다시 한 판"을 유도하는 문구를 결정하는 순수 로직.
//
// 스코어어택 게임에서 재시작을 만드는 감정은 "아깝다"이므로, 종료 사유(바닥선 도달)보다
// 직전 최고 기록과의 거리를 먼저 보여준다.
//
// 비교 기준은 반드시 "이번 판이 시작될 때의 최고 점수"여야 한다. useActionDogGame은
// game_over 진입 즉시 bestScore를 신기록으로 덮어쓰기 때문에, 그 값으로 계산하면
// 신기록일 때 남은 점수가 항상 0으로 나온다.

export type GameOverHighlight =
  // 비교할 이전 기록이 없는 첫 판
  | { kind: 'first_record' }
  // 이전 기록을 넘어섬. gain은 갱신 폭
  | { kind: 'new_record'; gain: number }
  // 이전 기록과 정확히 같은 점수
  | { kind: 'tie' }
  // 기록에 못 미침. remaining은 최고 기록까지 남은 점수
  | { kind: 'near_miss'; remaining: number };

export const resolveGameOverHighlight = (
  score: number,
  bestScoreBeforeRun: number,
): GameOverHighlight => {
  // 저장된 기록이 없거나(0) 손상된 값이면 비교 자체를 하지 않는다.
  if (!Number.isFinite(bestScoreBeforeRun) || bestScoreBeforeRun <= 0) {
    return { kind: 'first_record' };
  }

  if (!Number.isFinite(score)) {
    return { kind: 'first_record' };
  }

  if (score > bestScoreBeforeRun) {
    return { kind: 'new_record', gain: score - bestScoreBeforeRun };
  }

  if (score === bestScoreBeforeRun) {
    return { kind: 'tie' };
  }

  return { kind: 'near_miss', remaining: bestScoreBeforeRun - score };
};

const formatScore = (value: number): string => value.toLocaleString('ko-KR');

// 하이라이트를 화면 문구로 바꾼다. 표시 전용이라 렌더 단계에서 바로 호출해도 된다.
export const formatGameOverHighlight = (highlight: GameOverHighlight): string => {
  switch (highlight.kind) {
    case 'first_record':
      return '첫 기록 달성!';
    case 'new_record':
      return `신기록! 이전 기록 +${formatScore(highlight.gain)}점`;
    case 'tie':
      return '최고 기록과 동점!';
    case 'near_miss':
      return `최고 기록까지 ${formatScore(highlight.remaining)}점`;
  }
};
