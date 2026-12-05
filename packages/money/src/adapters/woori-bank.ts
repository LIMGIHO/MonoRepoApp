import type { BankAdapter } from '../domain/bank-adapter';
import type { RawTransaction } from '../domain/transaction';

// 우리은행 거래내역 페이지의 거래내역 표를 파싱한다.
// 검증된 컬럼 (2026-05): No / 거래일시 / 적요 / 기재내용 / 찾으신금액 / 맡기신금액 / 거래후잔액 / 취급기관 / 메모 / 선택
const HOST = 'spib.wooribank.com';

export const wooriBankAdapter: BankAdapter = {
  id: 'woori',
  name: '우리은행',
  matches: (url) => url.includes(HOST),
  parse: (doc) => {
    // ⚠️ textContent 사용(innerText 아님): 우리은행 거래표는 w2grid 가상 스크롤 그리드라
    // 화면 밖 행이 display:none(w2grid_hidedRow) 으로 숨겨져 있다. innerText 는 숨겨진
    // 요소에서 ''를 반환해 보이는 행만 읽히지만, textContent 는 DOM 의 모든 행을 읽는다.
    const text = (el: Element | null): string => (el?.textContent ?? '').trim();
    const tables = Array.from(doc.querySelectorAll('table')) as HTMLTableElement[];
    const table = tables.find((tb) => {
      const txt = tb.textContent ?? '';
      return txt.includes('거래일시') && txt.includes('찾으신금액');
    });
    if (!table) return [];

    const headers = Array.from(table.querySelectorAll('thead th, thead td')).map((th) =>
      text(th),
    );
    const rows = Array.from(table.querySelectorAll('tbody tr'))
      .map((tr) => Array.from(tr.querySelectorAll('td')).map((td) => text(td)))
      .filter((cells) => cells.length === headers.length);

    return rows.map((cells) => normalize(headers, cells));
  },
};

function normalize(headers: string[], cells: string[]): RawTransaction {
  const get = (key: string): string => {
    const i = headers.indexOf(key);
    return i >= 0 ? cells[i] : '';
  };

  const datetime = get('거래일시');
  const { occurredAt, occurredAtHasSeconds } = parseDateTime(datetime);
  const summary = get('적요');
  const detail = get('기재내용');
  const out = parseMoney(get('찾으신금액'));
  const inn = parseMoney(get('맡기신금액'));
  const balanceText = get('거래후잔액').replace(/[^0-9.-]/g, '');
  const balanceAfter = balanceText ? Number(balanceText) : NaN;
  const branch = get('취급기관');
  const memo = get('메모');

  const isOut = out > 0;
  return {
    occurredAt,
    occurredAtHasSeconds,
    amount: isOut ? out : inn,
    direction: isOut ? 'out' : 'in',
    counterparty: detail || summary || null,
    memo: memo || null,
    balanceAfter: Number.isFinite(balanceAfter) ? balanceAfter : null,
    branch: branch || null,
    rawText: cells.join(' | '),
  };
}

function parseMoney(s: string): number {
  if (!s) return 0;
  const n = Number(s.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

// "2026.05.31 10:14" → ISO (KST 기준)
function parseDateTime(s: string): Pick<RawTransaction, 'occurredAt' | 'occurredAtHasSeconds'> {
  const m = s.match(/(\d{4})\.(\d{2})\.(\d{2})\s+(\d{2}):(\d{2})(?::(\d{2}))?/);
  if (!m) return { occurredAt: new Date(s).toISOString() };
  const [, y, mo, d, h, mi, se] = m;
  return {
    occurredAt: new Date(`${y}-${mo}-${d}T${h}:${mi}:${se ?? '00'}+09:00`).toISOString(),
    occurredAtHasSeconds: se !== undefined,
  };
}
