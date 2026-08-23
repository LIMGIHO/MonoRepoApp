// Wordle식 텍스트 결과 카드.
//
// 왜 이미지가 아니라 텍스트인가:
// 기존 공유는 1080x1080 PNG를 만들어 시스템 공유 시트로 넘긴다(scoreCardShare.ts).
// 이미지는 카카오톡·디스코드에서 첨부로 취급돼 대화 흐름에 묻히고, 받는 쪽이 눌러서
// 열어야 내용이 보인다. 반면 텍스트는 말풍선 안에 그대로 펼쳐져 스크롤만 해도 읽히고,
// 어디든 붙여넣을 수 있다. Wordle이 퍼진 방식이 이쪽이다.
//
// 격자는 게임 종료 시점 보드의 바닥 몇 줄을 그대로 옮긴 것이라 판마다 달라지고,
// 점수를 직접 말하지 않아도 "어떻게 끝났는지"가 보인다.

import { BoardCell } from '../domain/gameTypes';

// 공유 격자에 담을 바닥 줄 수. 3줄이면 카톡 말풍선에서 줄바꿈 없이 들어가고,
// 세로 3개 매치라는 이 게임의 규칙 단위와도 맞는다.
export const SHARE_GRID_ROWS = 3;

const COLOR_EMOJI: Record<string, string> = {
  red: '🟥',
  blue: '🟦',
  yellow: '🟨',
  green: '🟩',
  orange: '🟧',
  purple: '🟪',
  white: '⬜',
};

// 아이템 블록은 종류를 구분하지 않고 하나로 묶는다. 종류별 이모지를 쓰면 격자가
// 시각적으로 산만해져서 "어떤 모양으로 끝났나"가 오히려 안 읽힌다.
const ITEM_EMOJI = '⭐';
const EMPTY_EMOJI = '⬛';

const toEmoji = (cell: BoardCell): string => {
  if (cell === null || cell === undefined) {
    return EMPTY_EMOJI;
  }
  return COLOR_EMOJI[cell] ?? ITEM_EMOJI;
};

// 보드의 바닥 SHARE_GRID_ROWS줄을 이모지 행 배열로 바꾼다.
// board[row][lane] 구조에서 row 0이 위쪽이므로 마지막 줄들이 바닥이다.
export const buildShareGrid = (board: BoardCell[][], rows = SHARE_GRID_ROWS): string[] => {
  if (!Array.isArray(board) || board.length === 0) {
    return [];
  }

  const start = Math.max(0, board.length - rows);
  return board.slice(start).map((row) => (Array.isArray(row) ? row.map(toEmoji).join('') : ''));
};

export interface ResultShareTextInput {
  score: number;
  bestCombo: number;
  board: BoardCell[][];
  // 판을 구분하는 표시. 날짜를 쓰면 같은 날 여러 번 공유해도 맥락이 남는다.
  dateLabel: string;
  // 받는 사람이 바로 눌러서 플레이할 수 있는 주소.
  playUrl: string;
}

// 붙여넣기 한 번으로 완결되는 텍스트를 만든다.
// 이미지 첨부 없이 이 문자열만으로 점수·판 모양·플레이 링크가 모두 전달돼야 한다.
export const buildResultShareText = ({
  score,
  bestCombo,
  board,
  dateLabel,
  playUrl,
}: ResultShareTextInput): string => {
  const grid = buildShareGrid(board);

  const lines = [
    `🐶 액션독 ${dateLabel}`,
    `${score.toLocaleString('ko-KR')}점 · 최고 콤보 ${bestCombo}`,
  ];

  if (grid.length > 0) {
    lines.push('', ...grid);
  }

  lines.push('', '내 기록 넘어보기 👉', playUrl);

  return lines.join('\n');
};

// KST 기준 날짜 라벨. 서버 없이 클라이언트에서만 쓰는 표시용 값이라
// 기기 시계를 그대로 신뢰한다.
export const formatShareDateLabel = (date: Date): string => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}.${month}.${day}`;
};
