import { describe, expect, it } from 'vitest';

import {
  buildSpeechQueueFromContent,
  isDateTimeMetaLine,
  isReferenceLinkLine,
  normalizeTextForSpeech,
  splitNumberedLineForSpeech,
} from './speechRules';

describe('speechRules', () => {
  it('번호 라인의 1번도 생략하지 않고 변환한다', () => {
    const parsed = splitNumberedLineForSpeech('1. 2006년에 설립된 회사입니다.');
    expect(parsed).not.toBeNull();
    expect(parsed?.number).toBe(1);
    expect(parsed?.numberText).toBe('일');
    expect(parsed?.contentText).toBe('2006년에 설립된 회사입니다.');
  });

  it('번호 라인을 한국어 발음 + 본문 형태로 큐에 넣는다', () => {
    const queue = buildSpeechQueueFromContent('1. 첫번째 문장\n2. 두번째 문장');
    expect(queue[0]).toEqual({ text: '일, 첫번째 문장', pauseType: 'numbered' });
    expect(queue[1]).toEqual({ text: '이, 두번째 문장', pauseType: 'numbered' });
  });

  it('날짜/시간 메타 라인은 제외 대상으로 판별한다', () => {
    expect(isDateTimeMetaLine('2026. 2. 28. 7:57')).toBe(true);
    expect(isDateTimeMetaLine('2026-02-28 07:57')).toBe(true);
    expect(isDateTimeMetaLine('2006년에 설립된 회사')).toBe(false);
  });

  it('영문 참고 링크 라인을 제외 대상으로 판별한다', () => {
    expect(
      isReferenceLinkLine(
        "Wall Street hit by UK mortgage lender collapse, raising fears of more credit 'cockroaches' | Reuters"
      )
    ).toBe(true);
    expect(isReferenceLinkLine('https://example.com/article')).toBe(true);
    expect(isReferenceLinkLine('2월 27일, 로이터 속보가 있어서 정리해 봅니다.')).toBe(false);
  });

  it('본문 큐 생성 시 날짜/링크 라인을 제거한다', () => {
    const content = [
      '2026. 2. 28. 7:57',
      "Wall Street hit by UK mortgage lender collapse, raising fears of more credit 'cockroaches' | Reuters",
      '',
      '1. 2006년에 설립된 회사가 있음.',
      '2. 두번째 항목 설명.',
    ].join('\n');

    const queue = buildSpeechQueueFromContent(content);
    expect(queue.map((x) => x.text)).toEqual(['일, 이천육 년에 설립된 회사가 있음.', '이, 두번째 항목 설명.']);
  });

  it('첫 줄 번호가 누락되고 다음 줄이 2번이면 1번으로 보정한다', () => {
    const queue = buildSpeechQueueFromContent('2006년에 설립된 회사가 있음.\n2. 두번째 항목 설명.');
    expect(queue.map((x) => x.text)).toEqual(['일, 이천육 년에 설립된 회사가 있음.', '이, 두번째 항목 설명.']);
  });

  it('세기와 연도를 한자어 숫자 및 공백으로 정규화한다', () => {
    expect(normalizeTextForSpeech('19세기와 2026년')).toBe('십구 세기와 이천이십육 년');
  });

  it('소수 단위와 약어를 읽기 형태로 정규화한다', () => {
    expect(normalizeTextForSpeech('AI API는 3.5km')).toBe(
      '에이 아이 에이피아이 는 삼 점 오 킬로미터'
    );
  });
});
