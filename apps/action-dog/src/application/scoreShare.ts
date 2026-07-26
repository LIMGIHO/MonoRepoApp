import { buildChallengeUrl } from './challengeLink';

export const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.giholim.actiondog';
export const SHARE_CACHE_PREFIX = 'actiondog-score-';

export const buildShareText = (score: number): string =>
  [
    `액션독에서 ${score}점을 기록했어요! 내 기록에 도전해보세요.`,
    PLAY_STORE_URL,
    buildChallengeUrl(score),
  ].join('\n');

export const buildShareCacheFileName = (score: number): string =>
  `${SHARE_CACHE_PREFIX}${score}-${Date.now()}.png`;

// 캐시 디렉터리 파일명 목록에서 오래된 공유 이미지(현재 파일 제외)를 정리 대상으로 고른다.
export const selectStaleShareFiles = (fileNames: string[], keepFileName?: string): string[] =>
  fileNames.filter((name) => name.startsWith(SHARE_CACHE_PREFIX) && name !== keepFileName);
