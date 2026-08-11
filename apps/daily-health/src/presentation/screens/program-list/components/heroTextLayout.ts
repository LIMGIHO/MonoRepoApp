export type HeroTextLayout = {
  /** 인사말에 허용할 최대 줄 수. */
  greetingLines: number;
  /** 최근 운동 카드의 프로그램 이름에 허용할 최대 줄 수. */
  programLines: number;
  /** 인사말에 넣을 사용자 이름의 최대 글자 수. */
  nameMaxLength: number;
};

const TINY_MAX_WIDTH = 350;

/**
 * 히어로 카드의 글자 처리 방식을 정한다.
 *
 * 카드가 모든 폭에서 세로로 쌓이므로 인사말과 프로그램 이름이 카드 전폭을 쓴다.
 * 그래서 줄 수는 폭과 무관하게 두 줄로 고정하고, 아주 좁은 기기에서만 이름을
 * 조금 더 짧게 자른다. 두 줄은 상한이지 고정 높이가 아니라서, 짧은 이름은
 * 그대로 한 줄로 끝난다.
 */
export const resolveHeroTextLayout = (width: number): HeroTextLayout => {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : TINY_MAX_WIDTH;

  return {
    greetingLines: 2,
    programLines: 2,
    nameMaxLength: safeWidth <= TINY_MAX_WIDTH ? 14 : 20,
  };
};
