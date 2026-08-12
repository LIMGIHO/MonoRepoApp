export type HourglassEmptyHint = {
  title: string;
  detail: string | null;
};

const NO_RECORD_TITLE = '오늘 기록이 없어요.';

/**
 * 기록이 없는 첫 화면은 뒤집기 동작을 알려줄 유일한 자리다. 다만 꺼둔 동작을
 * 안내하면 따라 해도 되지 않으므로, 켜져 있는 입력만 이야기한다.
 */
export const getEmptyHint = (
  faceFlipEnabled: boolean,
  verticalInversionEnabled: boolean,
): HourglassEmptyHint => {
  if (!faceFlipEnabled && !verticalInversionEnabled) {
    return { title: NO_RECORD_TITLE, detail: null };
  }

  if (verticalInversionEnabled && !faceFlipEnabled) {
    return {
      title: '⌛ 폰을 뒤집으면 알람이 시작돼요',
      detail: '위아래를 뒤집거나, 바닥에 둔 채 반 바퀴 돌려보세요.',
    };
  }

  if (faceFlipEnabled && !verticalInversionEnabled) {
    return {
      title: '⌛ 폰을 엎으면 알람이 시작돼요',
      detail: '화면이 바닥을 향하도록 뒤집어 보세요.',
    };
  }

  return {
    title: '⌛ 폰을 뒤집으면 알람이 시작돼요',
    detail: '위아래를 뒤집거나 화면을 아래로 엎어보세요. 바닥에 둔 채 반 바퀴 돌려도 돼요.',
  };
};
