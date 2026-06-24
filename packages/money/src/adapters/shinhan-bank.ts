import type { BankAdapter } from '../domain/bank-adapter';
import type { RawTransaction } from '../domain/transaction';

// 신한은행 거래내역 페이지 파싱
// 컬럼 (w2ui 그리드 grd_list): 거래일자 / 거래시간 / 적요 / 출금(원) / 입금(원) / 내용 / 잔액(원) / 거래점
const HOST = 'bank.shinhan.com';

export const shinhanBankAdapter: BankAdapter = {
  id: 'shinhan',
  name: '신한은행',
  matches: (url) => url.includes(HOST),
  parse: (doc) => {
    return parseFromGrid(doc);
  },
};

function parseFromGrid(doc: Document): RawTransaction[] {
  // 1순위: w2ui 레코드 div (grd_list_records 안의 row div들)
  const recordsDiv = doc.getElementById('grd_list_records');
  if (recordsDiv) {
    const rowDivs = Array.from(recordsDiv.querySelectorAll<HTMLElement>('[id^="grd_list_record_"]'));
    if (rowDivs.length > 0) {
      const parsed = rowDivs.map(parseRowDiv).filter(Boolean) as RawTransaction[];
      if (parsed.length > 0) return parsed;
    }
    // w2ui가 tr로 렌더링하는 경우
    const trs = Array.from(recordsDiv.querySelectorAll<HTMLTableRowElement>('tr'));
    if (trs.length > 0) {
      const parsed = trs.map(parseTableRow).filter(Boolean) as RawTransaction[];
      if (parsed.length > 0) return parsed;
    }
  }

  // 2순위: grd_list_body_table tbody
  const bodyTable = doc.getElementById('grd_list_body_table');
  if (bodyTable) {
    const trs = Array.from(bodyTable.querySelectorAll<HTMLTableRowElement>('tbody tr'));
    if (trs.length > 0) {
      const parsed = trs.map(parseTableRow).filter(Boolean) as RawTransaction[];
      if (parsed.length > 0) return parsed;
    }
  }

  // 3순위: 클래스로 찾기 (tableTyGrid result 테이블의 데이터 행)
  const gridTables = Array.from(doc.querySelectorAll<HTMLTableElement>('table')).filter((tb) => {
    const txt = tb.textContent ?? '';
    return txt.includes('거래일자') && txt.includes('잔액');
  });
  for (const table of gridTables) {
    const trs = Array.from(table.querySelectorAll<HTMLTableRowElement>('tbody tr'));
    if (trs.length > 0) {
      const parsed = trs.map(parseTableRow).filter(Boolean) as RawTransaction[];
      if (parsed.length > 0) return parsed;
    }
  }

  // 4순위(폴백): 헤더/데이터 테이블이 분리된 그리드 대비.
  // 문서 전체에서 "첫 셀이 거래일자 패턴(YYYY-MM-DD 또는 YYYY.MM.DD)"인 tr 을 직접 수집.
  const dateRe = /^\s*\d{4}[-.]\d{2}[-.]\d{2}\s*$/;
  const dataRows = Array.from(doc.querySelectorAll<HTMLTableRowElement>('tr')).filter((tr) => {
    const firstCell = tr.querySelector('td');
    return !!firstCell && dateRe.test(firstCell.textContent ?? '');
  });
  if (dataRows.length > 0) {
    const parsed = dataRows.map(parseTableRow).filter(Boolean) as RawTransaction[];
    if (parsed.length > 0) return parsed;
  }

  return [];
}

/** w2ui row div → cells 추출 */
function parseRowDiv(div: HTMLElement): RawTransaction | null {
  // textContent 사용: 가상 스크롤 그리드의 display:none 행도 읽기 위함(innerText 는 빈 값 반환).
  const cells = Array.from(div.querySelectorAll<HTMLElement>('td, div[class*="col"], div[style*="width"]'))
    .map((el) => el.textContent?.trim() ?? '');
  return cellsToTransaction(cells);
}

/** <tr> → cells 추출 */
function parseTableRow(tr: HTMLTableRowElement): RawTransaction | null {
  const cells = Array.from(tr.querySelectorAll<HTMLTableCellElement>('td'))
    .map((td) => td.textContent?.trim() ?? '');
  return cellsToTransaction(cells);
}

/**
 * 컬럼 순서: [거래일자, 거래시간, 적요, 출금(원), 입금(원), 내용, 잔액(원), 거래점]
 */
function cellsToTransaction(cells: string[]): RawTransaction | null {
  if (cells.length < 5) return null;

  const date = cells[0]?.replace(/[.\-]/g, '') ?? '';  // "2026.05.01" 또는 "2026-05-01" → "20260501"
  const time = cells[1]?.replace(/:/g, '') ?? '';   // "14:30:00" → "143000"
  const summary = cells[2] ?? '';
  const outStr = cells[3] ?? '';
  const inStr = cells[4] ?? '';
  const detail = cells[5] ?? '';
  const balStr = cells[6] ?? '';
  const branch = cells[7] ?? '';

  if (!date || date.length < 8) return null;

  const out = parseMoney(outStr);
  const inn = parseMoney(inStr);
  if (out === 0 && inn === 0) return null; // 빈 행 스킵

  const isOut = out > 0;
  return {
    occurredAt: parseDateTime(date, time),
    amount: isOut ? out : inn,
    direction: isOut ? 'out' : 'in',
    counterparty: detail || summary || null,
    memo: null,
    balanceAfter: parseMoney(balStr) || null,
    branch: branch || null,
    rawText: cells.join(' | '),
  };
}

function parseMoney(s: string): number {
  if (!s) return 0;
  const n = Number(s.replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

/** "20260501" + "143000" → ISO (KST) */
function parseDateTime(date: string, time: string): string {
  const y = date.slice(0, 4);
  const mo = date.slice(4, 6);
  const d = date.slice(6, 8);
  const h = time.slice(0, 2) || '00';
  const mi = time.slice(2, 4) || '00';
  const se = time.slice(4, 6) || '00';
  return new Date(`${y}-${mo}-${d}T${h}:${mi}:${se}+09:00`).toISOString();
}
