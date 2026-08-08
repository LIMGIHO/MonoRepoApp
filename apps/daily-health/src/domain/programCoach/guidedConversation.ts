import type { CoachChoice } from './changeRequest';

export const guidedCoachStartTurn =
  '프로그램 점검을 시작합니다. 현재 프로그램과 최근 기록을 바탕으로, 가장 중요한 한 가지를 선택지와 함께 질문해 주세요.';

export const formatCoachChoiceTurn = (choice: CoachChoice): string =>
  `선택: ${choice.id} — ${choice.label}`;
