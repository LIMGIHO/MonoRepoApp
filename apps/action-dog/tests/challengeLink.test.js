import { describe, expect, it } from 'vitest';

import {
  CHALLENGE_PERSIST_TTL_MS,
  MAX_CHALLENGE_SCORE,
  buildChallengeUrl,
  isValidChallengeScore,
  parseChallengeUrl,
  parseStoredChallenge,
  resolveChallengeResult,
  serializeChallengeState,
} from '../src/application/challengeLink';

describe('parseChallengeUrl', () => {
  it('정상 도전 링크에서 점수를 읽는다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=12345&v=1')).toEqual({ score: 12345 });
  });

  it('score 파라미터 순서가 달라도 읽는다', () => {
    expect(parseChallengeUrl('actiondog://challenge?v=1&score=42')).toEqual({ score: 42 });
  });

  it('score=0 은 유효하다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=0&v=1')).toEqual({ score: 0 });
  });

  it('음수 점수는 차단한다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=-5&v=1')).toBeNull();
  });

  it('숫자가 아닌 점수는 차단한다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=abc&v=1')).toBeNull();
    expect(parseChallengeUrl('actiondog://challenge?score=1.5&v=1')).toBeNull();
    expect(parseChallengeUrl('actiondog://challenge?score=&v=1')).toBeNull();
  });

  it('비정상적으로 큰 점수는 차단한다', () => {
    expect(parseChallengeUrl(`actiondog://challenge?score=${MAX_CHALLENGE_SCORE + 1}&v=1`)).toBeNull();
  });

  it('score가 없으면 null', () => {
    expect(parseChallengeUrl('actiondog://challenge?v=1')).toBeNull();
  });

  it('다른 스킴/호스트는 null', () => {
    expect(parseChallengeUrl('actiondog://home?score=10')).toBeNull();
    expect(parseChallengeUrl('https://example.com/challenge?score=10')).toBeNull();
    expect(parseChallengeUrl('actiondog://challengeX?score=10')).toBeNull();
  });

  it('빈 값/비문자열은 null', () => {
    expect(parseChallengeUrl('')).toBeNull();
    expect(parseChallengeUrl(null)).toBeNull();
    expect(parseChallengeUrl(undefined)).toBeNull();
  });

  it('v 파라미터가 없으면 v=1로 간주한다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=42')).toEqual({ score: 42 });
  });

  it('v=1이 아닌 버전은 차단한다', () => {
    expect(parseChallengeUrl('actiondog://challenge?score=42&v=2')).toBeNull();
    expect(parseChallengeUrl('actiondog://challenge?score=42&v=abc')).toBeNull();
  });

  it('MAX_CHALLENGE_SCORE 자체는 유효하다 (경계값 포함)', () => {
    expect(parseChallengeUrl(`actiondog://challenge?score=${MAX_CHALLENGE_SCORE}&v=1`)).toEqual({
      score: MAX_CHALLENGE_SCORE,
    });
  });

  it('호스트 뒤 trailing slash는 허용한다', () => {
    expect(parseChallengeUrl('actiondog://challenge/?score=5&v=1')).toEqual({ score: 5 });
  });
});

describe('buildChallengeUrl', () => {
  it('점수로 도전 URL을 만든다', () => {
    expect(buildChallengeUrl(999)).toBe('actiondog://challenge?score=999&v=1');
  });

  it('round-trip: build 후 parse하면 같은 점수', () => {
    expect(parseChallengeUrl(buildChallengeUrl(777))).toEqual({ score: 777 });
  });
});

describe('resolveChallengeResult', () => {
  it('내 점수가 도전 점수 이상이면 success', () => {
    expect(resolveChallengeResult(100, 100)).toBe('success');
    expect(resolveChallengeResult(101, 100)).toBe('success');
  });

  it('내 점수가 도전 점수 미만이면 retry', () => {
    expect(resolveChallengeResult(99, 100)).toBe('retry');
  });
});

describe('parseStoredChallenge', () => {
  const NOW = 1_700_000_000_000;

  it('방금 저장한 값은 복원된다', () => {
    const raw = serializeChallengeState(12345, NOW);
    expect(parseStoredChallenge(raw, NOW)).toEqual({ score: 12345 });
  });

  it('TTL 이내면 복원된다', () => {
    const raw = serializeChallengeState(500, NOW - (CHALLENGE_PERSIST_TTL_MS - 1));
    expect(parseStoredChallenge(raw, NOW)).toEqual({ score: 500 });
  });

  it('TTL을 넘기면 복원하지 않는다 — 다음날 일반 실행은 기존 화면과 같아야 한다', () => {
    const raw = serializeChallengeState(500, NOW - (CHALLENGE_PERSIST_TTL_MS + 1));
    expect(parseStoredChallenge(raw, NOW)).toBeNull();
  });

  it('점수 0도 복원된다', () => {
    const raw = serializeChallengeState(0, NOW);
    expect(parseStoredChallenge(raw, NOW)).toEqual({ score: 0 });
  });

  it('MAX_CHALLENGE_SCORE를 넘는 저장값은 복원하지 않는다', () => {
    const raw = JSON.stringify({ score: MAX_CHALLENGE_SCORE + 1, savedAtMs: NOW });
    expect(parseStoredChallenge(raw, NOW)).toBeNull();
  });

  it('정수가 아닌 점수는 복원하지 않는다', () => {
    expect(parseStoredChallenge(JSON.stringify({ score: 12.5, savedAtMs: NOW }), NOW)).toBeNull();
  });

  it('구버전 포맷(숫자 문자열)은 복원하지 않는다', () => {
    expect(parseStoredChallenge('12345', NOW)).toBeNull();
  });

  it('손상된 값/빈 값은 복원하지 않는다', () => {
    expect(parseStoredChallenge('{oops', NOW)).toBeNull();
    expect(parseStoredChallenge('', NOW)).toBeNull();
    expect(parseStoredChallenge(null, NOW)).toBeNull();
    expect(parseStoredChallenge(undefined, NOW)).toBeNull();
    expect(parseStoredChallenge('null', NOW)).toBeNull();
  });

  it('savedAtMs가 없거나 숫자가 아니면 복원하지 않는다', () => {
    expect(parseStoredChallenge(JSON.stringify({ score: 10 }), NOW)).toBeNull();
    expect(parseStoredChallenge(JSON.stringify({ score: 10, savedAtMs: 'x' }), NOW)).toBeNull();
  });

  it('미래 시각으로 저장된 값은 신뢰하지 않는다', () => {
    const raw = serializeChallengeState(10, NOW + 60_000);
    expect(parseStoredChallenge(raw, NOW)).toBeNull();
  });
});

describe('isValidChallengeScore', () => {
  it('0 이상 MAX 이하 정수만 유효하다', () => {
    expect(isValidChallengeScore(0)).toBe(true);
    expect(isValidChallengeScore(MAX_CHALLENGE_SCORE)).toBe(true);
    expect(isValidChallengeScore(MAX_CHALLENGE_SCORE + 1)).toBe(false);
    expect(isValidChallengeScore(-1)).toBe(false);
    expect(isValidChallengeScore(1.5)).toBe(false);
    expect(isValidChallengeScore(Number.NaN)).toBe(false);
    expect(isValidChallengeScore(Number.POSITIVE_INFINITY)).toBe(false);
  });
});
