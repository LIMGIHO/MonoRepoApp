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
  return toSinoKorean(String(Math.floor(num)));
}

const SINO_DIGITS = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
const SMALL_UNITS = ['', '십', '백', '천'];
const ACRONYM_READINGS: Record<string, string> = {
  AI: '에이 아이',
  API: '에이피아이',
  CPU: '씨피유',
  GPU: '지피유',
  IT: '아이티',
  URL: '유알엘',
};
const LATIN_LETTER_READINGS: Record<string, string> = {
  A: '에이', B: '비', C: '씨', D: '디', E: '이', F: '에프', G: '지', H: '에이치',
  I: '아이', J: '제이', K: '케이', L: '엘', M: '엠', N: '엔', O: '오', P: '피',
  Q: '큐', R: '알', S: '에스', T: '티', U: '유', V: '브이', W: '더블유', X: '엑스',
  Y: '와이', Z: '지',
};
const UNIT_READINGS: Record<string, string> = {
  km: '킬로미터', kg: '킬로그램', cm: '센티미터', mm: '밀리미터', m: '미터',
};

function toSinoDigit(value: string): string {
  return SINO_DIGITS[Number(value)] ?? value;
}

function toSinoKorean(value: string): string {
  const digits = String(value).replace(/^0+/, '') || '0';
  if (!/^\d+$/.test(digits)) return value;
  if (digits === '0') return '영';

  return [...digits]
    .reverse()
    .map((digit, index) => {
      if (digit === '0') return '';
      const unit = SMALL_UNITS[index % 4];
      return `${digit === '1' && unit ? '' : toSinoDigit(digit)}${unit}`;
    })
    .reverse()
    .join('');
}

function readLatinLetter(letter: string): string {
  return LATIN_LETTER_READINGS[letter.toUpperCase()] ?? letter;
}

function readUnit(unit: string): string {
  return UNIT_READINGS[unit.toLowerCase()] ?? unit;
}

export function normalizeTextForSpeech(text: string): string {
  return normalizeLineForSpeech(text)
    .replace(/([A-Z]{2,})([가-힣])/g, '$1 $2')
    .replace(/(\d+)세기/g, (_, value) => `${toSinoKorean(value)} 세기`)
    .replace(/(\d{4})년/g, (_, value) => `${toSinoKorean(value)} 년`)
    .replace(
      /(\d+)\.(\d+)\s*(km|kg|cm|mm|m)\b/gi,
      (_, whole, fraction, unit) =>
        `${toSinoKorean(whole)} 점 ${[...fraction].map(toSinoDigit).join(' ')} ${readUnit(unit)}`
    )
    .replace(/\b[A-Z]{2,}\b/g, (word) =>
      ACRONYM_READINGS[word] ?? [...word].map(readLatinLetter).join(' ')
    )
    .replace(/([가-힣])([A-Za-z0-9])/g, '$1 $2')
    .replace(/([A-Za-z0-9])([가-힣])/g, '$1 $2')
    .replace(/\s{2,}/g, ' ')
    .trim();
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
        queue.push({
          text: `${numbered.numberText}, ${normalizeTextForSpeech(numbered.contentText)}`,
          pauseType: 'numbered',
        });
      } else {
        // 첫 줄 번호가 DOM에서 탈락한 경우(예: 2번부터만 남는 케이스) 암묵적 1번 보정
        if (idx === 0 && lines.length > 1) {
          const nextNumbered = splitNumberedLineForSpeech(lines[1]);
          if (nextNumbered && nextNumbered.number === 2) {
            queue.push({ text: `일, ${normalizeTextForSpeech(line)}`, pauseType: 'numbered' });
            return;
          }
        }
        queue.push({ text: normalizeTextForSpeech(line), pauseType: 'line' });
      }
    });

    if (queue.length > 0) {
      const last = queue[queue.length - 1];
      last.pauseType = last.pauseType === 'numbered' ? 'numbered' : 'paragraph';
    }
  }
  return queue;
}
