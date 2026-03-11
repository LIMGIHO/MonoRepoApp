import { describe, expect, it } from 'vitest';

import { createInitialGameState, forceDropRow, restartGame, stepGame, tapLane } from '../src/application/gameEngine';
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
    expect(next.board[0][0]).toBe('item_bomb');
    expect(next.itemCooldownMs).toBe(10_000);
  });

  it('점수 구간에 따라 줄 생성 속도가 빨라진다', () => {
    const tiers = [
      { score: 0, interval: 4_000 },
      { score: 10_000, interval: 3_800 },
      { score: 25_000, interval: 3_500 },
      { score: 50_000, interval: 3_200 },
      { score: 90_000, interval: 2_800 },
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

  it('3초가 지나면 콤보가 자동으로 만료된다', () => {
    const state = {
      ...createInitialGameState(),
      combo: 3,
      comboMissCount: 1,
      comboExpiresAtMs: 3_000,
      elapsedMs: 3_000,
    };

    const next = stepGame(state, 1, () => 0.2);
    expect(next.combo).toBe(0);
    expect(next.comboMissCount).toBe(0);
    expect(next.comboExpiresAtMs).toBe(0);
  });
});
