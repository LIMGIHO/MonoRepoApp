import { describe, expect, it } from 'vitest';

import { activateBoardItem, createInitialGameState, forceDropRow, restartGame, stepGame, tapLane } from '../src/application/gameEngine';
import { getColorClearTargetColor } from '../src/domain/itemRules';
import { BOARD_ROWS, LANE_COUNT, ROW_GENERATE_INTERVAL_MS, SCORE_PER_BLOCK } from '../src/domain/gameConstants';

const makeEmptyBoard = () =>
  Array.from({ length: BOARD_ROWS }, () => Array.from({ length: LANE_COUNT }).fill(null));

const laneHeight = (board, lane) => {
  let count = 0;
  for (let row = 0; row < BOARD_ROWS; row += 1) {
    if (board[row][lane] === null) {
      break;
    }
    count += 1;
  }
  return count;
};

const isAnyItem = (cell) =>
  ['item_bomb', 'item_col_clear', 'item_row_clear', 'item_color_clear', 'item_time_stop', 'item_board_clear'].includes(cell);

describe('action-dog game engine (엄마의 3단정리 룰)', () => {
  it('재시작 시 시작 줄이 생성된다', () => {
    const state = restartGame(() => 0);

    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      expect(laneHeight(state.board, lane)).toBe(4);
    }

    expect(state.phase).toBe('playing');
    expect(state.selectedLane).toBeNull();
  });

  it('주기마다 한 줄(3블록)이 내려온다', () => {
    const state = restartGame(() => 0.3);
    const next = stepGame(state, ROW_GENERATE_INTERVAL_MS, () => 0.3);

    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      expect(laneHeight(next.board, lane)).toBe(5);
    }
  });

  it('새 줄 생성으로 세 개가 완성되면 자동으로 제거되고 점수/콤보가 반영된다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'yellow';
    board[1][0] = 'yellow';
    board[2][0] = 'yellow';

    const state = {
      ...createInitialGameState(),
      board,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const next = stepGame(state, 0, () => 0);

    expect(next.board[0][0]).not.toBe('yellow');
    expect(next.board[1][0]).toBeNull();
    expect(next.board[2][0]).toBeNull();
    expect(next.board[3][0]).toBeNull();
    expect(next.removedBlocks).toBe(3);
    expect(next.combo).toBe(1);
    expect(next.score).toBe(3 * SCORE_PER_BLOCK);
  });

  it('행 생성 시 동일 열 상단 2개와 같은 색의 3연속은 피한다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'red';
    board[1][0] = 'red';

    const base = {
      ...createInitialGameState(),
      board,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const next = stepGame(base, 0, () => 0);

    expect(next.board[0][0]).not.toBe('red');
  });

  it('점수 구간에 따라 생성 가능한 색상 수가 확장된다', () => {
    const tiers = [
      { score: 0, expected: 'yellow' },
      { score: 10_000, expected: 'green' },
      { score: 25_000, expected: 'orange' },
      { score: 50_000, expected: 'purple' },
      { score: 90_000, expected: 'white' },
    ];

    tiers.forEach(({ score, expected }) => {
      const state = {
        ...createInitialGameState(),
        board: makeEmptyBoard(),
        score,
        rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
      };

      const next = stepGame(state, 0, () => 0.999_999);
      expect(next.board[0][0]).toBe(expected);
    });
  });

  it('점수 8,000 이상 + 쿨다운 0이면 아이템 블록이 확률적으로 등장한다', () => {
    const state = {
      ...createInitialGameState(),
      board: makeEmptyBoard(),
      score: 8_000,
      itemCooldownMs: 0,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const next = stepGame(state, 0, () => 0);
    expect(isAnyItem(next.board[0][0])).toBe(true);
    expect(next.itemCooldownMs).toBe(10_000);
  });

  it('아이템이 오래 안 나오면 pity 규칙으로 강제 등장한다', () => {
    const state = {
      ...createInitialGameState(),
      board: makeEmptyBoard(),
      score: 136_000,
      itemCooldownMs: 0,
      rowsWithoutItem: 12,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const next = stepGame(state, 0, () => 0.99);
    const topRow = next.board[0];
    const hasItem = topRow.some((cell) =>
      ['item_bomb', 'item_col_clear', 'item_row_clear', 'item_color_clear', 'item_time_stop', 'item_board_clear'].includes(cell),
    );

    expect(hasItem).toBe(true);
    expect(next.itemCooldownMs).toBe(10_000);
    expect(next.rowsWithoutItem).toBe(0);
  });

  it('점수가 높아질수록 아이템 등장 확률이 조금씩 증가한다', () => {
    const lowScoreState = {
      ...createInitialGameState(),
      board: makeEmptyBoard(),
      score: 8_000,
      itemCooldownMs: 0,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const highScoreState = {
      ...createInitialGameState(),
      board: makeEmptyBoard(),
      score: 900_000,
      itemCooldownMs: 0,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const lowScoreNext = stepGame(lowScoreState, 0, () => 0.07);
    const highScoreNext = stepGame(highScoreState, 0, () => 0.07);

    expect(isAnyItem(lowScoreNext.board[0][0])).toBe(false);
    expect(isAnyItem(highScoreNext.board[0][0])).toBe(true);
  });

  it('위험 상태가 아니면 보드 전체삭제 아이템은 등장하지 않는다', () => {
    const state = {
      ...createInitialGameState(),
      board: makeEmptyBoard(),
      score: 120_000,
      itemCooldownMs: 0,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const rolls = [0, 0, 0, 0];
    const next = stepGame(state, 0, () => rolls.shift() ?? 0);

    expect(next.board[0][0]).not.toBe('item_board_clear');
  });

  it('위험 상태에서는 보드 전체삭제 아이템이 추가 확률로 등장할 수 있다', () => {
    const board = makeEmptyBoard();
    for (let row = 0; row < 10; row += 1) {
      board[row][1] = 'red';
    }

    const state = {
      ...createInitialGameState(),
      board,
      score: 120_000,
      itemCooldownMs: 0,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const rolls = [0, 0, 0];
    const next = stepGame(state, 0, () => rolls.shift() ?? 0);

    expect(next.board[0][0]).toBe('item_board_clear');
  });

  it('보드 전체삭제 아이템을 누르면 보드의 모든 블록이 제거된다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'item_board_clear';
    board[0][1] = 'yellow';
    board[1][1] = 'green';
    board[0][2] = 'red';

    const state = {
      ...createInitialGameState(),
      board,
      selectedLane: null,
    };

    const next = tapLane(state, 0);

    expect(next.lastTriggeredSpecialEffect).toBe('board_clear');
    expect(next.board.every((row) => row.every((cell) => cell === null))).toBe(true);
    expect(next.removedBlocks).toBe(4);
    expect(next.score).toBeGreaterThan(0);
  });

  it('점수 구간에 따라 줄 생성 속도가 빨라진다', () => {
    const tiers = [
      { score: 0, interval: 4_000 },
      { score: 69_000, interval: 4_000 },
      { score: 100_000, interval: 4_000 },
      { score: 250_000, interval: 3_667 },
      { score: 500_000, interval: 3_111 },
      { score: 750_000, interval: 2_556 },
      { score: 1_000_000, interval: 2_000 },
      { score: 1_125_000, interval: 1_750 },
      { score: 1_250_000, interval: 1_500 },
      { score: 1_375_000, interval: 1_250 },
      { score: 1_500_000, interval: 1_000 },
      { score: 1_700_000, interval: 1_000 },
    ];

    tiers.forEach(({ score, interval }) => {
      const state = {
        ...createInitialGameState(),
        score,
      };

      const next = stepGame(state, 0, () => 0.2);
      expect(next.rowIntervalMs).toBe(interval);
    });
  });

  it('첫 탭은 열 선택, 두 번째 탭은 이동으로 동작한다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'red';
    board[1][0] = 'blue';
    board[0][1] = 'yellow';

    const state = {
      ...createInitialGameState(),
      board,
    };

    const selected = tapLane(state, 0);
    expect(selected.selectedLane).toBe(0);

    const moved = tapLane(selected, 1);
    expect(moved.selectedLane).toBeNull();
    expect(moved.board[1][1]).toBe('blue');
    expect(moved.board[1][0]).toBeNull();
  });

  it('이동 후 하단 3개가 같으면 제거되고 점수/콤보가 반영된다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'green';
    board[0][1] = 'green';
    board[1][1] = 'green';

    const state = {
      ...createInitialGameState(),
      board,
    };

    const selected = tapLane(state, 0);
    const cleared = tapLane(selected, 1);

    expect(cleared.board[0][1]).toBeNull();
    expect(cleared.board[1][1]).toBeNull();
    expect(cleared.board[2][1]).toBeNull();
    expect(cleared.removedBlocks).toBe(3);
    expect(cleared.combo).toBe(1);
    expect(cleared.score).toBe(3 * SCORE_PER_BLOCK);
  });

  it('열이 가득 찬 상태에서 다음 생성 타이밍이 오면 게임오버 된다', () => {
    const board = makeEmptyBoard();
    for (let row = 0; row < BOARD_ROWS; row += 1) {
      board[row][2] = 'purple';
    }

    const state = {
      ...createInitialGameState(),
      board,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const next = stepGame(state, 0, () => 0.5);

    expect(next.phase).toBe('game_over');
    expect(next.gameOverReason).toBe('danger_line');
  });

  it('강제 드롭 액션으로 한 줄이 즉시 내려온다', () => {
    const state = restartGame(() => 0.2);
    const next = forceDropRow(state, () => 0.2);

    for (let lane = 0; lane < LANE_COUNT; lane += 1) {
      expect(laneHeight(next.board, lane)).toBe(5);
    }
  });

  it('아이템 블록 이동 시 아이템 효과가 발동된다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'item_bomb';
    board[0][1] = 'red';
    board[1][1] = 'blue';
    board[2][1] = 'green';
    board[0][2] = 'yellow';

    const state = {
      ...createInitialGameState(),
      board,
      elapsedMs: 1_000,
    };

    const selected = tapLane(state, 0);
    const moved = tapLane(selected, 1);

    expect(moved.removedBlocks).toBeGreaterThan(0);
    expect(moved.combo).toBe(1);
    expect(moved.score).toBeGreaterThan(0);
  });

  it('새 액티브 아이템도 일반 아이템 행 생성 확률에서 낮은 비중으로 등장할 수 있다', () => {
    const state = {
      ...createInitialGameState(),
      board: makeEmptyBoard(),
      score: 80_000,
      itemCooldownMs: 0,
      rowAccumulatorMs: ROW_GENERATE_INTERVAL_MS,
    };

    const next = stepGame(state, 0, () => 0.01);

    const topRow = next.board[0];
    expect(topRow.some((cell) => cell === 'item_color_clear' || cell === 'item_time_stop')).toBe(true);
  });

  it('색상 전체 제거 아이템은 해당 블록을 직접 누르면 현재 표시 색상을 전부 제거한다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'item_color_clear';
    board[1][1] = 'red';
    board[0][2] = 'blue';

    const state = {
      ...createInitialGameState(),
      board,
      elapsedMs: 0,
    };

    expect(getColorClearTargetColor(state.score, state.elapsedMs)).toBe('red');

    const next = activateBoardItem(state, 0, 0);

    expect(next.selectedLane).toBeNull();
    expect(next.removedBlocks).toBe(2);
    expect(next.board[0][0]).toBeNull();
    expect(next.board[1][1]).toBeNull();
    expect(next.combo).toBe(1);
  });

  it('폭탄 아이템은 해당 블록을 직접 누르면 주변을 즉시 터뜨린다', () => {
    const board = makeEmptyBoard();
    board[1][0] = 'red';
    board[0][1] = 'blue';
    board[1][1] = 'item_bomb';
    board[2][1] = 'green';
    board[1][2] = 'yellow';

    const state = {
      ...createInitialGameState(),
      board,
      elapsedMs: 0,
    };

    const next = activateBoardItem(state, 1, 1);

    expect(next.removedBlocks).toBe(5);
    expect(next.board[1][1]).toBeNull();
    expect(next.combo).toBe(1);
  });

  it('시간 정지 아이템은 해당 블록을 직접 누르면 지속 시간 동안 줄이 내려오지 않는다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'item_time_stop';
    board[0][1] = 'red';
    board[0][2] = 'blue';

    const state = {
      ...createInitialGameState(),
      board,
      rowAccumulatorMs: 3_900,
    };

    const activated = activateBoardItem(state, 0, 0);

    expect(activated.timeStopRemainingMs).toBeGreaterThan(0);
    expect(activated.board[0][0]).toBeNull();

    const stepped = stepGame(activated, 500, () => 0.2);
    expect(stepped.board).toEqual(activated.board);
    expect(stepped.timeStopRemainingMs).toBeGreaterThan(0);

    const forcedDrop = forceDropRow(activated, () => 0.2);
    expect(forcedDrop.board).toEqual(activated.board);
  });

  it('콤보는 제거 없이 최대 3번 이동까지 유지된다', () => {
    for (let miss = 1; miss <= 3; miss += 1) {
      const board = makeEmptyBoard();
      board[0][0] = 'red';
      board[0][1] = 'blue';
      board[0][2] = 'yellow';

      const state = {
        ...createInitialGameState(),
        board,
        combo: 2,
        comboMissCount: miss - 1,
        comboExpiresAtMs: 3_000,
        elapsedMs: 1_000,
      };

      const next = tapLane(tapLane(state, 0), 1);
      expect(next.combo).toBe(2);
      expect(next.comboMissCount).toBe(miss);
    }
  });

  it('제거 없이 4번째 이동 실패 시 콤보가 끊긴다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'red';
    board[0][1] = 'blue';
    board[0][2] = 'yellow';

    const state = {
      ...createInitialGameState(),
      board,
      combo: 2,
      comboMissCount: 3,
      comboExpiresAtMs: 3_000,
      elapsedMs: 1_000,
    };

    const next = tapLane(tapLane(state, 0), 1);
    expect(next.combo).toBe(0);
    expect(next.comboMissCount).toBe(0);
    expect(next.comboExpiresAtMs).toBe(0);
  });

  it('강제 드롭만으로는 콤보가 끊기지 않는다', () => {
    const state = {
      ...createInitialGameState(),
      combo: 3,
      comboMissCount: 1,
      comboExpiresAtMs: 3_000,
      elapsedMs: 3_000,
      rowAccumulatorMs: 0,
    };

    const next = forceDropRow(state, () => 0.2);
    expect(next.combo).toBe(3);
    expect(next.comboMissCount).toBe(1);
  });

  it('매치 제거 후 상단 블록이 아래로 떨어진다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'green';
    board[0][1] = 'blue';
    board[1][1] = 'green';
    board[2][1] = 'green';

    const state = {
      ...createInitialGameState(),
      board,
    };

    const selected = tapLane(state, 0);
    const cleared = tapLane(selected, 1);

    expect(cleared.board[0][1]).toBe('blue');
    expect(cleared.board[1][1]).toBeNull();
    expect(cleared.board[2][1]).toBeNull();
    expect(cleared.board[3][1]).toBeNull();
  });

  it('첫 제거 이후 새로 바닥에 닿은 3개는 연쇄 제거되고 콤보가 증가한다', () => {
    const board = makeEmptyBoard();
    board[0][0] = 'green';
    board[0][1] = 'blue';
    board[1][1] = 'blue';
    board[2][1] = 'blue';
    board[3][1] = 'green';
    board[4][1] = 'green';

    const state = {
      ...createInitialGameState(),
      board,
    };

    const selected = tapLane(state, 0);
    const chained = tapLane(selected, 1);

    expect(chained.removedBlocks).toBe(6);
    expect(chained.combo).toBe(2);
    expect(chained.score).toBe(9 * SCORE_PER_BLOCK);
    expect(chained.board[0][1]).toBeNull();
    expect(chained.board[1][1]).toBeNull();
    expect(chained.board[2][1]).toBeNull();
  });
});
