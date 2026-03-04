export type SpeechPauseType = 'line' | 'paragraph' | 'numbered';

export type SpeechQueueItem = {
  text: string;
  pauseType: SpeechPauseType;
};

export function normalizeLineForSpeech(line: string): string {
  let text = String(line || '').trim();
  // 한글 뒤 괄호 한자 표기는 중복 낭독되므로 제거
  text = text.replace(/[（(]\s*[\u2E80-\u2EFF\u3400-\u9FFF\uF900-\uFAFF\s·ㆍ]+\s*[)）]/g, '');
  return text.replace(/\s{2,}/g, ' ').trim();
}

export function numberToKoreanReading(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return String(num || '');
  const digit = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  if (num < 10) return digit[num];
  if (num < 100) {
    const tens = Math.floor(num / 10);
    const ones = num % 10;
    const tensPart = tens === 1 ? '십' : `${digit[tens]}십`;
    return `${tensPart}${ones ? digit[ones] : ''}`;
  }
  return String(num);
}

export function splitNumberedLineForSpeech(
  line: string
): { number: number; numberText: string; contentText: string } | null {
  const text = String(line || '').trim();
  const m = text.match(/^(\d{1,3})\s*[.)]\s*(.+)$/);
  if (!m) return null;
  const n = Number.parseInt(m[1], 10);
  const rest = m[2].trim();
  if (!rest) return null;
  return {
    number: n,
    numberText: numberToKoreanReading(n),
    contentText: rest,
  };
}

export function isDateTimeMetaLine(line: string): boolean {
  const t = normalizeLineForSpeech(line);
  if (!t) return false;
  if (/^\d{4}[./-]\s*\d{1,2}[./-]\s*\d{1,2}([.]?)\s*(오전|오후|am|pm)?\s*\d{1,2}:\d{2}$/i.test(t)) return true;
  if (/^\d{4}년\s*\d{1,2}월\s*\d{1,2}일\s*(오전|오후)?\s*\d{1,2}:\d{2}$/i.test(t)) return true;
  return false;
}

export function isReferenceLinkLine(line: string): boolean {
  const t = normalizeLineForSpeech(line);
  if (!t) return false;
  if (/^https?:\/\//i.test(t)) return true;
  // 한글이 없는 영문 링크형 제목은 참고 링크 가능성이 높아 낭독에서 제외
  if (!/[가-힣]/.test(t)) {
    if (/[|]/.test(t)) return true;
    if (/\b(reuters|bloomberg|wsj|cnbc)\b/i.test(t)) return true;
  }
  return false;
}

export function shouldSkipSpeechLine(line: string): boolean {
  const t = normalizeLineForSpeech(line);
  if (!t) return true;
  if (t.length < 2) return true;
  if (isDateTimeMetaLine(t)) return true;
  if (isReferenceLinkLine(t)) return true;
  return false;
}

export function buildSpeechQueueFromContent(content: string): SpeechQueueItem[] {
  const paragraphs = String(content || '')
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);

  const queue: SpeechQueueItem[] = [];
  for (const paragraph of paragraphs) {
    const lines = paragraph
      .split(/\n+/)
      .map((line) => normalizeLineForSpeech(line))
      .filter((line) => !shouldSkipSpeechLine(line));

    lines.forEach((line, idx) => {
      const numbered = splitNumberedLineForSpeech(line);
      if (numbered) {
        // 숫자 그대로 두면 TTS가 "1, 2, 3"을 "일, 이, 삼"으로 안정적으로 읽는 편
        queue.push({ text: `${numbered.number}, ${numbered.contentText}`, pauseType: 'numbered' });
      } else {
        // 첫 줄 번호가 DOM에서 탈락한 경우(예: 2번부터만 남는 케이스) 암묵적 1번 보정
        if (idx === 0 && lines.length > 1) {
          const nextNumbered = splitNumberedLineForSpeech(lines[1]);
          if (nextNumbered && nextNumbered.number === 2) {
            queue.push({ text: `1, ${line}`, pauseType: 'numbered' });
            return;
          }
        }
        queue.push({ text: line, pauseType: 'line' });
      }
    });

    if (queue.length > 0) {
      const last = queue[queue.length - 1];
      last.pauseType = last.pauseType === 'numbered' ? 'numbered' : 'paragraph';
    }
  }
  return queue;
}
