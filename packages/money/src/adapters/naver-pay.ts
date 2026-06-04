import type { RawTransaction } from '../domain/transaction';

// ============================================================
// 네이버페이 머니 거래내역 API 응답 파싱
// POST /paymoney/api/history/paymoneyList
//
// 실제 필드명 (전부 대문자):
//   PAYDTTM        - 거래 일시 (KST, YYYYMMDDHHMMSS)
//   PAYAMT         - 금액 (음수=출금/결제, 양수=입금/충전)
//   TITLE          - 상대처/가맹점명
//   DESCRIPTION    - 설명/메모
//   BALANCE        - 거래 후 잔액
//   FILTER         - 구분 ("use"=결제·사용, "charge"=충전·입금, "interest"=이자, 등)
//   TRANSACTIONSEQ - 거래 고유번호
// ============================================================

// 느슨한 타입 — 실제 필드명이 버전마다 다를 수 있으므로 Record 로 접근
type NaverPayItem = Record<string, unknown>;

/** KST 기준 YYYYMMDDHHMMSS → ISO 8601 UTC */
function parseDatetime(s: string | undefined): string {
  if (!s) return new Date().toISOString();
  const clean = String(s).replace(/\D/g, ''); // 숫자만 추출
  if (clean.length < 8) return new Date().toISOString();
  const y  = clean.slice(0, 4);
  const mo = clean.slice(4, 6);
  const d  = clean.slice(6, 8);
  const h  = clean.length >= 10 ? clean.slice(8, 10) : '00';
  const mi = clean.length >= 12 ? clean.slice(10, 12) : '00';
  const sc = clean.length >= 14 ? clean.slice(12, 14) : '00';
  try {
    return new Date(`${y}-${mo}-${d}T${h}:${mi}:${sc}+09:00`).toISOString();
  } catch {
    return new Date().toISOString();
  }
}

function toNumber(v: unknown): number {
  if (v === undefined || v === null) return 0;
  if (typeof v === 'number') return Math.abs(v);
  const n = parseInt(String(v).replace(/[^0-9-]/g, ''), 10);
  return isNaN(n) ? 0 : Math.abs(n);
}

/** 방향 판별
 *  1순위: PAYAMT 부호 (음수=출금, 양수=입금)
 *  2순위: FILTER 값 ("use"=출금, "charge"/"interest"/"income"=입금)
 *  3순위: TYPE/기타 필드
 */
function resolveDirection(item: NaverPayItem): 'in' | 'out' {
  // 1순위: PAYAMT 부호 (가장 확실)
  const payAmt = item['PAYAMT'] ?? item['payAmt'];
  if (payAmt !== undefined && payAmt !== null) {
    const n = typeof payAmt === 'number' ? payAmt : parseFloat(String(payAmt));
    if (!isNaN(n)) return n >= 0 ? 'in' : 'out';
  }

  // 2순위: FILTER 코드
  const filter = String(item['FILTER'] ?? item['filter'] ?? item['TYPE'] ?? item['type'] ?? '').toLowerCase();
  const IN_FILTERS  = ['charge', 'interest', 'income', 'refund', 'cancel', 'deposit', 'in', '입금', '충전', '이자', '환불'];
  const OUT_FILTERS = ['use', 'pay', 'payment', 'out', '결제', '사용', '출금'];
  if (IN_FILTERS.some((f) => filter.includes(f))) return 'in';
  if (OUT_FILTERS.some((f) => filter.includes(f))) return 'out';

  return 'out';
}

/** 상대처/가맹점명 탐색 — 대/소문자 모두 시도 */
function resolveCounterparty(item: NaverPayItem): string | null {
  const fields = [
    'TITLE', 'title',
    'DESCRIPTION', 'description',
    'merchantName', 'merchantNm', 'payerName', 'shopName',
    'contents', 'summary', 'content', 'goodsName',
  ];
  for (const f of fields) {
    const v = item[f];
    if (v && typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/** 일시 탐색 — 대/소문자 모두 시도 */
function resolveDateStr(item: NaverPayItem): string | undefined {
  const fields = [
    'PAYDTTM', 'paydttm',
    'TRADEDTTM', 'tradeDttm',
    'historyDttm', 'trxDttm', 'payDate', 'useDttm', 'regDttm',
  ];
  for (const f of fields) {
    const v = item[f];
    if (v && typeof v === 'string') return v;
  }
  return undefined;
}

/** 금액 탐색 — PAYAMT 는 음수일 수 있으므로 절댓값 사용 */
function resolveAmount(item: NaverPayItem): number {
  const fields = [
    'PAYAMT', 'payAmt',
    'BALANCE', // fallback only — BALANCE 는 잔액이므로 마지막
    'amt', 'amount', 'trxAmt', 'useAmt', 'chargeAmt', 'price', 'totalAmt',
  ];
  for (const f of fields) {
    // BALANCE 는 잔액이라 금액으로 쓰면 안 됨
    if (f === 'BALANCE' || f === 'balance') continue;
    const v = item[f];
    if (v !== undefined && v !== null) {
      const n = typeof v === 'number' ? Math.abs(v) : Math.abs(parseFloat(String(v).replace(/[^0-9.-]/g, '')));
      if (!isNaN(n) && n > 0) return n;
    }
  }
  return 0;
}

/** 잔액 탐색 */
function resolveBalance(item: NaverPayItem): number | null {
  const fields = [
    'BALANCE', 'balance',
    'afterAmt', 'afterPayAmt', 'afterBalance', 'remainAmt', 'balanceAmt',
  ];
  for (const f of fields) {
    const v = item[f];
    if (v !== undefined && v !== null) {
      const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[^0-9.-]/g, ''));
      if (!isNaN(n)) return n;
    }
  }
  return null;
}

// ============================================================
// 핵심: JSON에서 거래 배열을 재귀 탐색
// 키 이름에 관계없이 "오브젝트의 배열"이면 후보로 취급
// ============================================================

/**
 * JSON 오브젝트 안에서 첫 번째로 발견되는 non-empty 오브젝트 배열을 반환.
 * 알려진 키를 우선 시도하고, 없으면 모든 키를 재귀 탐색.
 */
export function extractNaverPayItems(json: unknown): NaverPayItem[] {
  if (Array.isArray(json) && json.length > 0) return json as NaverPayItem[];
  if (!json || typeof json !== 'object') return [];

  function search(obj: Record<string, unknown>, depth: number): NaverPayItem[] | null {
    if (depth > 5) return null;

    // 1순위: 알려진 리스트 키
    const knownKeys = [
      'paymoneyHistoryList', 'payMoneyHistoryVoList', 'payMoneyHistoryList',
      'historyList', 'payHistoryList', 'historyVoList',
      'list', 'payList', 'items', 'records', 'data',
      'transactions', 'tradeList', 'useList', 'paymentList',
    ];
    for (const key of knownKeys) {
      const v = obj[key];
      if (Array.isArray(v) && v.length > 0 && typeof v[0] === 'object') {
        console.log('[MoneyBook][NaverPay] 리스트 키 발견:', key, '→', v.length, '건');
        return v as NaverPayItem[];
      }
    }

    // 2순위: 모든 배열 키 탐색 (오브젝트 배열인 것)
    for (const [key, val] of Object.entries(obj)) {
      if (Array.isArray(val) && val.length > 0 && val[0] && typeof val[0] === 'object') {
        console.log('[MoneyBook][NaverPay] 배열 자동 발견:', key, '→', val.length, '건');
        return val as NaverPayItem[];
      }
    }

    // 3순위: 중첩 오브젝트 재귀
    for (const [, val] of Object.entries(obj)) {
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const found = search(val as Record<string, unknown>, depth + 1);
        if (found) return found;
      }
    }

    return null;
  }

  const result = search(json as Record<string, unknown>, 0);
  return result ?? [];
}

/** 네이버페이 API 응답 JSON → RawTransaction[] */
export function parseNaverPayResponse(json: unknown): RawTransaction[] {
  const items: NaverPayItem[] = Array.isArray(json)
    ? (json as NaverPayItem[])
    : extractNaverPayItems(json);

  if (items.length > 0) {
    console.log('[MoneyBook][NaverPay] 첫 번째 아이템 키:', Object.keys(items[0]).join(', '));
  }

  const txs: RawTransaction[] = [];
  for (const item of items) {
    const dateStr   = resolveDateStr(item);
    const occurredAt = parseDatetime(dateStr);
    const amount    = resolveAmount(item);
    if (amount === 0) continue;

    const direction    = resolveDirection(item);
    const counterparty = resolveCounterparty(item);
    const memo         = String(item['memo'] ?? item['remark'] ?? item['statusNm'] ?? item['note'] ?? '').trim() || null;
    const balanceAfter = resolveBalance(item);

    txs.push({
      occurredAt,
      amount,
      direction,
      counterparty,
      memo,
      balanceAfter,
      branch: null,
      rawText: '',
    });
  }
  return txs;
}

export const naverPayAdapter = { parseNaverPayResponse, extractNaverPayItems };
