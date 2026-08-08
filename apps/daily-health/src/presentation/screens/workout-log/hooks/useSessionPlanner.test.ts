import { describe, expect, it } from 'vitest';

import { getSuggestedDayIdForNewDate } from './useSessionPlanner';

describe('getSuggestedDayIdForNewDate', () => {
  it('5일 벤치프레스를 완료한 뒤 6일 새 세션은 다음 분할인 스쿼트를 선택한다', () => {
    expect(
      getSuggestedDayIdForNewDate({
        date: '2026-08-06',
        program: {
          id: 'five-three-one',
          days: [
            { id: 'press', order: 0 },
            { id: 'deadlift', order: 1 },
            { id: 'bench', order: 2 },
            { id: 'squat', order: 3 },
          ],
        },
        sessions: [
          {
            programId: 'five-three-one',
            dayId: 'bench',
            date: '2026-08-05',
            status: 'completed',
            startedAt: 1,
            endedAt: 2,
          },
        ],
      })
    ).toBe('squat');
  });

  it('최소 반복 실패로 재시도를 택한 5/3/1 세션은 같은 분할을 다시 선택한다', () => {
    expect(
      getSuggestedDayIdForNewDate({
        date: '2026-08-06',
        program: {
          id: 'five-three-one',
          days: [
            { id: 'press', order: 0 },
            { id: 'deadlift', order: 1 },
            { id: 'bench', order: 2 },
            { id: 'squat', order: 3 },
          ],
        },
        sessions: [
          {
            programId: 'five-three-one',
            dayId: 'bench',
            date: '2026-08-05',
            status: 'completed',
            startedAt: 1,
            endedAt: 2,
            protocolSession: { kind: 'five-three-one', cycle: 1, week: 2, trainingMaxKg: 100, isDeload: false, minimumRepFailure: true },
          },
        ],
      })
    ).toBe('bench');
  });
});
