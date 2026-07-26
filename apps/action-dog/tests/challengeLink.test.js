import { describe, expect, it } from 'vitest';

import {
  MAX_CHALLENGE_SCORE,
  buildChallengeUrl,
  parseChallengeUrl,
  resolveChallengeResult,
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
