const DIGIT_ONLY = /^\d+$/;

function normalizeSegment(segment: string): number {
  const trimmed = segment.trim();
  if (DIGIT_ONLY.test(trimmed)) {
    return Number(trimmed);
  }
  const num = Number.parseInt(trimmed.replace(/[^\d].*$/, ''), 10);
  return Number.isFinite(num) ? num : 0;
}

export function compareVersions(a: string, b: string): number {
  const left = String(a || '0').split('.');
  const right = String(b || '0').split('.');
  const len = Math.max(left.length, right.length);
  for (let i = 0; i < len; i += 1) {
    const av = normalizeSegment(left[i] ?? '0');
    const bv = normalizeSegment(right[i] ?? '0');
    if (av > bv) return 1;
    if (av < bv) return -1;
  }
  return 0;
}
