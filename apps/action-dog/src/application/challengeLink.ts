// 도전 링크 순수 로직. 향후 Android App Links(https) 전환 시 이 파일만 교체하면 되도록 분리한다.
// 전달받은 점수는 절대 랭킹/최고점수로 신뢰하지 않는다. 도전 화면 표시와 결과 비교에만 쓴다.

export const CHALLENGE_SCHEME = 'actiondog';
export const CHALLENGE_HOST = 'challenge';
export const MAX_CHALLENGE_SCORE = 100_000_000;

export interface ChallengeLink {
  score: number;
}

export type ChallengeResult = 'success' | 'retry';

const CHALLENGE_URL_PREFIX = `${CHALLENGE_SCHEME}://${CHALLENGE_HOST}`;

const readScoreParam = (query: string): string | null => {
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    const key = eq === -1 ? pair : pair.slice(0, eq);
    if (key === 'score') {
      return eq === -1 ? '' : pair.slice(eq + 1);
    }
  }
  return null;
};

export const parseChallengeUrl = (url: string | null | undefined): ChallengeLink | null => {
  if (typeof url !== 'string' || url.length === 0) {
    return null;
  }

  // 스킴+호스트가 정확히 actiondog://challenge 여야 한다 (challengeX 등 방지).
  if (!url.startsWith(CHALLENGE_URL_PREFIX)) {
    return null;
  }
  const rest = url.slice(CHALLENGE_URL_PREFIX.length);
  if (rest.length > 0 && rest[0] !== '?' && rest[0] !== '/') {
    return null;
  }

  const queryIndex = url.indexOf('?');
  if (queryIndex === -1) {
    return null;
  }

  const scoreRaw = readScoreParam(url.slice(queryIndex + 1));
  if (scoreRaw === null || !/^\d+$/.test(scoreRaw)) {
    return null; // 숫자만 허용 → 음수/소수/빈값/문자 차단
  }

  const score = Number(scoreRaw);
  if (!Number.isFinite(score) || score < 0 || score > MAX_CHALLENGE_SCORE) {
    return null;
  }

  return { score };
};

export const buildChallengeUrl = (score: number): string =>
  `${CHALLENGE_URL_PREFIX}?score=${score}&v=1`;

export const resolveChallengeResult = (myScore: number, challengeScore: number): ChallengeResult =>
  myScore >= challengeScore ? 'success' : 'retry';
