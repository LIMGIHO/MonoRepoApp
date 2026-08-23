import { describe, expect, it } from 'vitest';

import {
  buildResultShareText,
  buildShareGrid,
  formatShareDateLabel,
} from '../src/application/resultShareText';

const row = (...cells) => cells;

describe('buildShareGrid', () => {
  it('보드의 바닥 3줄만 이모지로 바꾼다', () => {
    const board = [
      row('red', 'red', 'red'),
      row('blue', null, 'yellow'),
      row('green', 'orange', 'purple'),
      row('white', null, 'red'),
    ];

    expect(buildShareGrid(board)).toEqual(['🟦⬛🟨', '🟩🟧🟪', '⬜⬛🟥']);
  });

  it('아이템 블록은 종류와 무관하게 하나의 기호로 묶는다', () => {
    const board = [row('item_bomb', 'item_time_stop', 'item_board_clear')];
    expect(buildShareGrid(board)).toEqual(['⭐⭐⭐']);
  });

  it('보드가 3줄보다 짧으면 있는 만큼만 만든다', () => {
    expect(buildShareGrid([row('red', 'blue', 'yellow')])).toEqual(['🟥🟦🟨']);
  });

  it('빈 보드는 빈 배열을 돌려준다', () => {
    expect(buildShareGrid([])).toEqual([]);
  });
});

describe('buildResultShareText', () => {
  const board = [
    row('red', 'red', 'red'),
    row('blue', null, 'yellow'),
    row('green', 'orange', 'purple'),
  ];

  it('점수·콤보·격자·링크가 한 덩어리 텍스트로 나온다', () => {
    const text = buildResultShareText({
      score: 266400,
      bestCombo: 18,
      board,
      dateLabel: '2026.08.09',
      playUrl: 'https://example.com/play',
    });

    expect(text).toBe(
      [
        '🐶 액션독 2026.08.09',
        '266,400점 · 최고 콤보 18',
        '',
        '🟥🟥🟥',
        '🟦⬛🟨',
        '🟩🟧🟪',
        '',
        '내 기록 넘어보기 👉',
        'https://example.com/play',
      ].join('\n'),
    );
  });

  it('점수는 천 단위로 끊어 읽기 쉽게 만든다', () => {
    const text = buildResultShareText({
      score: 1229000,
      bestCombo: 4,
      board,
      dateLabel: '2026.08.09',
      playUrl: 'https://example.com/play',
    });

    expect(text).toContain('1,229,000점');
  });

  it('보드가 비어 있어도 점수와 링크는 남는다', () => {
    const text = buildResultShareText({
      score: 100,
      bestCombo: 0,
      board: [],
      dateLabel: '2026.08.09',
      playUrl: 'https://example.com/play',
    });

    expect(text).toContain('100점');
    expect(text).toContain('https://example.com/play');
    // 격자가 없으면 빈 줄만 늘어나지 않아야 한다.
    expect(text).not.toContain('\n\n\n');
  });
});

describe('formatShareDateLabel', () => {
  it('연.월.일을 두 자리로 채워 만든다', () => {
    expect(formatShareDateLabel(new Date(2026, 7, 9))).toBe('2026.08.09');
    expect(formatShareDateLabel(new Date(2026, 11, 25))).toBe('2026.12.25');
  });
});
