// 도전 링크 순수 로직. 향후 Android App Links(https) 전환 시 이 파일만 교체하면 되도록 분리한다.
// 전달받은 점수는 절대 랭킹/최고점수로 신뢰하지 않는다. 도전 화면 표시와 결과 비교에만 쓴다.

export const CHALLENGE_SCHEME = 'actiondog';
export const CHALLENGE_HOST = 'challenge';
export const MAX_CHALLENGE_SCORE = 100_000_000;
// 링크 포맷 버전. score 파라미터의 의미가 바뀌는 등 향후 포맷이 달라지면 올린다.
// v가 없는 링크는 이 버전 이전에 발급된 것으로 보고 하위 호환으로 허용하되,
// 다른 값이 명시된 링크(예: v=2)는 이 파서가 이해하지 못하는 포맷이므로 차단한다.
export const CHALLENGE_LINK_VERSION = '1';

export interface ChallengeLink {
  score: number;
}

export type ChallengeResult = 'success' | 'retry';

const CHALLENGE_URL_PREFIX = `${CHALLENGE_SCHEME}://${CHALLENGE_HOST}`;

const readParam = (query: string, name: string): string | null => {
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    const key = eq === -1 ? pair : pair.slice(0, eq);
    if (key === name) {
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
  // 호스트 뒤에는 쿼리(?)가 바로 오거나, Android가 bare-host 커스텀 스킴 URI에
  // 붙이는 trailing slash(/) 하나만 허용한다. 그 외 경로 세그먼트는 차단한다.
  if (rest.length > 0 && rest[0] !== '?' && !(rest[0] === '/' && (rest.length === 1 || rest[1] === '?'))) {
    return null;
  }

  const queryIndex = url.indexOf('?');
  if (queryIndex === -1) {
    return null;
  }

  const query = url.slice(queryIndex + 1);

  const scoreRaw = readParam(query, 'score');
  if (scoreRaw === null || !/^\d+$/.test(scoreRaw)) {
    return null; // 숫자만 허용 → 음수/소수/빈값/문자 차단
  }

  const score = Number(scoreRaw);
  if (!Number.isFinite(score) || score < 0 || score > MAX_CHALLENGE_SCORE) {
    return null;
  }

  const versionRaw = readParam(query, 'v');
  // v가 없으면 버전 1(구버전 링크)로 간주해 허용하고, 명시된 값이 다르면 차단한다.
  if (versionRaw !== null && versionRaw !== CHALLENGE_LINK_VERSION) {
    return null;
  }

  return { score };
};

export const buildChallengeUrl = (score: number): string =>
  `${CHALLENGE_URL_PREFIX}?score=${score}&v=${CHALLENGE_LINK_VERSION}`;

export const resolveChallengeResult = (myScore: number, challengeScore: number): ChallengeResult =>
  myScore >= challengeScore ? 'success' : 'retry';
