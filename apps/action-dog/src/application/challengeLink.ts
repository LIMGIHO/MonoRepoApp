// 도전 링크 순수 로직. 향후 Android App Links(https) 전환 시 이 파일만 교체하면 되도록 분리한다.
// 전달받은 점수는 절대 랭킹/최고점수로 신뢰하지 않는다. 도전 화면 표시와 결과 비교에만 쓴다.

export const CHALLENGE_SCHEME = 'actiondog';
export const CHALLENGE_HOST = 'challenge';
export const MAX_CHALLENGE_SCORE = 100_000_000;
// 링크 포맷 버전. score 파라미터의 의미가 바뀌는 등 향후 포맷이 달라지면 올린다.
// v가 없는 링크는 이 버전 이전에 발급된 것으로 보고 하위 호환으로 허용하되,
// 다른 값이 명시된 링크(예: v=2)는 이 파서가 이해하지 못하는 포맷이므로 차단한다.
export const CHALLENGE_LINK_VERSION = '1';
// 도전 점수를 AsyncStorage에 들고 있을 수 있는 최대 시간.
// 프로세스 킬 후 재실행처럼 "도전 진행 중" 복귀는 살려두되, 다음날 일반 실행까지
// 배너가 남아있는 것은 막기 위한 경계값이다 (스펙: 일반 실행은 기존과 동일해야 함).
export const CHALLENGE_PERSIST_TTL_MS = 6 * 60 * 60 * 1000;

export interface ChallengeLink {
  score: number;
}

export interface PersistedChallengeState {
  score: number;
  savedAtMs: number;
}

export type ChallengeResult = 'success' | 'retry';

// parseChallengeUrl과 복원(restore) 경로가 "유효한 점수"를 서로 다르게 정의하지 않도록
// 단일 기준으로 둔다: 음이 아닌 정수이면서 MAX_CHALLENGE_SCORE 이하.
export const isValidChallengeScore = (value: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= MAX_CHALLENGE_SCORE;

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
  if (!isValidChallengeScore(score)) {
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

// 도전 점수를 저장할 때 쓰는 직렬화 포맷. 점수와 함께 저장 시각을 남겨야
// 복원 시점에 TTL을 판단할 수 있다.
export const serializeChallengeState = (score: number, savedAtMs: number): string =>
  JSON.stringify({ score, savedAtMs } satisfies PersistedChallengeState);

// 저장된 문자열을 복원한다. 다음 경우 모두 null(도전 없음)로 처리한다:
// - JSON이 아니거나 형태가 다른 값(구버전에서 저장한 숫자 문자열 포함)
// - 점수가 유효 범위를 벗어난 값
// - 저장된 지 CHALLENGE_PERSIST_TTL_MS를 넘긴 값
// 마지막 조건이 "일반 실행에서는 기존 화면과 동일" 요구를 지켜준다. 링크로 시작한
// 도전은 프로세스가 죽었다 살아나도 이어지지만, 하루 뒤 그냥 앱을 켰을 때는 사라진다.
export const parseStoredChallenge = (
  raw: string | null | undefined,
  nowMs: number,
): ChallengeLink | null => {
  if (typeof raw !== 'string' || raw.length === 0) {
    return null;
  }

  let decoded: unknown;
  try {
    decoded = JSON.parse(raw);
  } catch {
    return null; // 구버전 포맷(예: "12345")이나 손상된 값
  }

  if (typeof decoded !== 'object' || decoded === null) {
    return null;
  }

  const { score, savedAtMs } = decoded as Partial<PersistedChallengeState>;
  if (typeof score !== 'number' || !isValidChallengeScore(score)) {
    return null;
  }
  if (typeof savedAtMs !== 'number' || !Number.isFinite(savedAtMs)) {
    return null;
  }

  const age = nowMs - savedAtMs;
  // 미래 시각(기기 시계 변경 등)도 신뢰하지 않는다.
  if (age < 0 || age > CHALLENGE_PERSIST_TTL_MS) {
    return null;
  }

  return { score };
};
