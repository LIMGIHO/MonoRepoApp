import type { TxDirection } from './transaction';

// 가계부 카테고리 키 (고정 셋). DB에는 transactions.category 에 이 key 문자열을 저장.
export type CategoryKey =
  | 'salary'
  | 'transfer'
  | 'internal'
  | 'food'
  | 'cafe'
  | 'transport'
  | 'shopping'
  | 'mart'
  | 'convenience'
  | 'utility'
  | 'telecom'
  | 'medical'
  | 'culture'
  | 'allowance'
  | 'donation'
  | 'puppy_allowance'
  | 'etc';

export interface CategoryMeta {
  key: CategoryKey;
  label: string;
  color: string;
  /** 요약(수입/지출 합계)에서 제외할 카테고리인지. 내 계좌 간 이동 등. */
  excluded?: boolean;
}

// 화면 표시 순서 = 이 배열 순서
// 색 팔레트: 서로 겹치지 않게 색상환에 분산 + 유사군은 명도로 구분.
export const CATEGORIES: CategoryMeta[] = [
  { key: 'salary', label: '급여/수입', color: '#15803d' },       // 진초록
  { key: 'transfer', label: '이체', color: '#64748b' },          // 슬레이트
  { key: 'internal', label: '내계좌이체(제외)', color: '#cbd5e1', excluded: true }, // 옅은 회색
  { key: 'food', label: '식비', color: '#ef4444' },              // 빨강
  { key: 'cafe', label: '카페/간식', color: '#92400e' },         // 갈색
  { key: 'transport', label: '교통', color: '#2563eb' },         // 파랑
  { key: 'shopping', label: '쇼핑', color: '#9333ea' },          // 보라
  { key: 'mart', label: '마트/생필품', color: '#14b8a6' },       // 청록(teal)
  { key: 'convenience', label: '편의점', color: '#f59e0b' },      // 앰버
  { key: 'utility', label: '공과금', color: '#334155' },         // 진한 슬레이트
  { key: 'telecom', label: '통신', color: '#06b6d4' },           // 시안
  { key: 'medical', label: '의료', color: '#be123c' },           // 진한 로즈
  { key: 'culture', label: '문화/여가', color: '#ec4899' },      // 핑크
  { key: 'allowance', label: '용돈', color: '#f97316' },         // 주황
  { key: 'puppy_allowance', label: '인삼이', color: '#84cc16' }, // 라임
  { key: 'donation', label: '기부금', color: '#eab308' },        // 노랑
  { key: 'etc', label: '기타', color: '#9ca3af' },               // 회색
];

/** 요약에서 제외되는 카테고리(내계좌이체 등) 여부 */
export function isExcludedCategory(key: string | null | undefined): boolean {
  return !!categoryMeta(key).excluded;
}

/** 수입 카테고리 여부 (그 외는 지출 카테고리) */
export function isIncomeCategory(key: string | null | undefined): boolean {
  return key === 'salary';
}

const CATEGORY_MAP: Record<CategoryKey, CategoryMeta> = CATEGORIES.reduce(
  (acc, c) => {
    acc[c.key] = c;
    return acc;
  },
  {} as Record<CategoryKey, CategoryMeta>,
);

export function categoryMeta(key: string | null | undefined): CategoryMeta {
  if (key && key in CATEGORY_MAP) return CATEGORY_MAP[key as CategoryKey];
  return CATEGORY_MAP.etc;
}

export function categoryLabel(key: string | null | undefined): string {
  return categoryMeta(key).label;
}

// ============================================================
// 🤖 LLM 자동분류 도입 계획 (TODO)
//
// 현재: 정적 키워드 매칭 (KEYWORD_RULES) — 빠르지만 커버리지 한계
// → "완전방사 동물복지 유정란 (10구) 외 2" 같은 상품명 형태는 키워드로 한계
//
// [단계 1] 로컬 LLM (Ollama) — 오프라인/무료
//   - 모델: llama3.2:3b, qwen2.5:3b, EEVE-Korean (한국어 지원)
//   - 장점: 무료, 인터넷 없이 동작, 개인정보 안전
//   - 단점: Ollama 설치 필요, 소형 모델 정확도 제한
//   - 연동: packages/money/src/domain/classify-ai.ts
//          → Ollama REST API (http://localhost:11434/api/generate)
//
// [단계 2] 프론티어 LLM (Claude Haiku / GPT-4o-mini) — 고정확도
//   - 비용: Claude Haiku ~$0.0001/건 (100만 건에 $100)
//   - 트리거: transactions INSERT → Supabase Edge Function → Anthropic/OpenAI API
//   - 프롬프트: 상대처 + 메모 텍스트 → CategoryKey 반환 (JSON mode)
//   - 폴백: API 실패 시 아래 키워드 분류(classify)로 대체
//
// 구현 포인트:
//   - packages/money/src/domain/classify-ai.ts  — AI 분류 함수
//   - supabase/functions/classify-tx/index.ts   — Edge Function
//   - 사용자 설정: LLM 모드 선택 (off / local / cloud) + API 키 입력
// ============================================================

// 키워드 → 카테고리. 위에서부터 먼저 매칭되는 것을 사용 (구체적인 것 우선).
const KEYWORD_RULES: { key: CategoryKey; words: string[] }[] = [
  {
    key: 'cafe',
    words: [
      '스타벅스', 'starbucks', '투썸', '이디야', '커피', '컴포즈', '메가커피',
      '빽다방', '폴바셋', '카페', '베이커리', '파리바게뜨', '뚜레쥬르', '던킨',
      '배스킨', '공차', '할리스', '블루보틀', '커피빈',
    ],
  },
  {
    key: 'food',
    words: [
      // 배달 플랫폼
      '배달의민족', '배민', '요기요', '쿠팡이츠',
      // 외식·음식점
      '식당', '김밥', '치킨', '피자', '버거', '맥도날드', '롯데리아', '버거킹',
      '맘스터치', '분식', '국밥', '찌개', '돈까스', '우동', '라멘', '초밥',
      '식육', '푸드', '레스토랑', '한식', '중식', '일식', '양식',
      '주점', '호프', '포차', '이자카야',
      // 육류·수산
      '닭고기', '닭', '소고기', '돼지고기', '삼겹살', '목살', '갈비', '스테이크',
      '오리고기', '양고기', '생선', '연어', '고등어', '삼치', '갈치', '참치',
      '새우', '오징어', '꽃게', '대게', '조개', '굴', '전복', '낙지', '문어',
      // 농산물·채소·과일
      '유정란', '달걀', '계란', '우유', '치즈', '버터', '두부', '콩나물',
      '채소', '과일', '사과', '배', '포도', '딸기', '복숭아', '수박', '참외',
      '방울토마토', '토마토', '오이', '호박', '당근', '양파', '파', '마늘',
      '고구마', '감자', '무', '배추', '상추', '시금치', '깻잎',
      // 가공식품·밀키트
      '라면', '과자', '빵', '떡', '쌀', '잡곡', '밀가루', '햄', '소시지',
      '요거트', '아이스크림', '통조림', '캔', '즉석식품', '밀키트', '냉동식품',
      // 양념·조미료
      '간장', '된장', '고추장', '참기름', '들기름', '식용유', '설탕', '소금',
      '식초', '케첩', '마요네즈',
    ],
  },
  {
    key: 'convenience',
    words: [
      'gs25', 'cu', '씨유', '세븐일레븐', '이마트24', '미니스톱', '편의점',
    ],
  },
  {
    key: 'mart',
    words: [
      // 대형마트
      '이마트', '홈플러스', '롯데마트', '코스트코', '킴스클럽', '농협하나로',
      // 슈퍼·잡화
      '마트', '슈퍼',
      // 생필품
      '다이소', '생활용품', '휴지', '세제', '샴푸', '비누', '치약', '칫솔',
      '기저귀', '물티슈',
    ],
  },
  {
    key: 'transport',
    words: [
      '카카오택시', '카카오 t', '택시', '지하철', '버스', '교통', '코레일', 'ktx',
      'srt', '하이패스', '주유', '오일', 'gs칼텍스', 'sk에너지', '에쓰오일', '주차',
      '톨게이트', '한국도로공사', '티머니', '캐시비', '공항버스', '리무진',
    ],
  },
  {
    key: 'shopping',
    words: [
      '쿠팡', '11번가', '지마켓', 'g마켓', '옥션', '무신사', '쓱', 'ssg',
      '롯데백화점', '신세계', '현대백화점', '아울렛', '의류', '패션',
      '나이키', '아디다스', '자라', 'h&m', '유니클로', '탑텐',
    ],
  },
  {
    key: 'telecom',
    words: [
      'skt', 'sk텔레콤', 'kt', 'lg유플러스', 'lgu', '유플러스', '통신', '요금제',
      '인터넷', '넷플릭스', 'netflix', '유튜브', 'youtube', '왓챠', '디즈니',
      '애플뮤직', '스포티파이', '웨이브', '티빙', '시즌', '쿠팡플레이',
      'apple', 'appstore', 'googleplay', '구글플레이', '네이버플러스',
    ],
  },
  {
    key: 'utility',
    words: [
      '한국전력', '한전', '전기요금', '도시가스', '가스요금', '수도', '상수도',
      '관리비', '아파트관리', '난방', '국민건강보험', '건강보험', '국민연금',
      '세금', '국세', '지방세', '재산세', '자동차세',
    ],
  },
  {
    key: 'medical',
    words: [
      '병원', '의원', '약국', '치과', '한의원', '클리닉', '메디', '의료',
      '건강검진', '피부과', '성형외과', '안과', '이비인후과', '정형외과',
      '내과', '산부인과', '소아과', '정신건강', '상급종합병원',
    ],
  },
  {
    key: 'culture',
    words: [
      'cgv', '롯데시네마', '메가박스', '영화', '극장', '도서', '서점', '교보문고',
      '예스24', '알라딘', '문화', '공연', '전시', '헬스', '피트니스', '짐', 'pc방',
      '노래방', '게임', '독서실', '스터디', '수영', '테니스', '골프', '필라테스',
      '요가', '클라이밍', '볼링',
    ],
  },
];

export interface ClassifyInput {
  counterparty: string | null;
  memo: string | null;
  direction: TxDirection;
  bank?: string | null;   // 카드/계좌별 기본 분류에 사용
  amount?: number;        // 금액 조건 매칭에 사용
}

/**
 * 거래의 상대처/메모 키워드로 카테고리 키를 추론한다.
 *
 * 처리:
 *   - KEYWORD_RULES 매칭 → 해당 카테고리 (지출 카테고리 키워드 — 식비/편의점 등)
 *   - 미매칭 → etc (in/out 무관)
 *
 * 'salary' 분류는 자동분류로 결정하지 않음.
 * 사용자가 명시적으로 룰을 등록하거나 수동 분류한 경우에만 'salary'가 됨.
 *
 * 입금이 지출 카테고리로 가는 경우는 보통 결제 취소·환불이므로
 * 합산 시 그 카테고리의 지출을 차감해서 net 처리됨.
 */
export function classify(tx: ClassifyInput): CategoryKey {
  const hay = `${tx.counterparty ?? ''} ${tx.memo ?? ''}`.toLowerCase();

  if (hay.trim()) {
    for (const rule of KEYWORD_RULES) {
      if (rule.words.some((w) => hay.includes(w.toLowerCase()))) {
        return rule.key;
      }
    }
  }
  return 'etc';
}

// ============================================================
// 사용자 규칙(상대처/메모 매칭) 기반 카테고리 결정
// ============================================================

export type RuleMatchType = 'exact' | 'contains';
export type RuleMatchField = 'counterparty' | 'memo' | 'bank';

export interface UserCategoryRule {
  id: string;
  pattern: string;
  matchField: RuleMatchField;
  matchType: RuleMatchType;
  categoryKey: CategoryKey;
  enabled: boolean;
  priority: number;
  /** null이면 금액 조건 무시. min==max면 정확, min<max면 범위 */
  amountMin?: number | null;
  amountMax?: number | null;
  /** 이 룰에 매칭되는 거래는 합계(수입/지출)에서 제외 */
  excludeFromTotal?: boolean;
}

/** 비교용 정규화: 앞뒤 공백 제거 + 연속 공백 1칸 + 소문자 */
function normalize(s: string): string {
  return s.replace(/\s+/g, ' ').trim().toLowerCase();
}

/** 거래가 규칙에 매칭되는지 */
export function matchesRule(
  tx: ClassifyInput,
  rule: Pick<UserCategoryRule, 'pattern' | 'matchField' | 'matchType' | 'amountMin' | 'amountMax'>,
): boolean {
  let raw: string | null | undefined;
  if (rule.matchField === 'memo') raw = tx.memo;
  else if (rule.matchField === 'bank') raw = tx.bank;
  else raw = tx.counterparty;

  const value = normalize(raw ?? '');
  const pattern = normalize(rule.pattern);
  if (!pattern) return false;
  const patternMatch = rule.matchType === 'exact'
    ? value === pattern
    : value.includes(pattern);
  if (!patternMatch) return false;

  // 금액 조건 (둘 다 null이면 무시)
  const min = rule.amountMin;
  const max = rule.amountMax;
  if (min == null && max == null) return true;
  const amt = tx.amount;
  if (amt == null) return false;
  if (min != null && amt < min) return false;
  if (max != null && amt > max) return false;
  return true;
}

/**
 * 활성 규칙 중 매칭되는 첫 규칙의 카테고리. 없으면 null.
 * 우선순위: 완전일치(exact) > 부분일치(contains), 그다음 priority 내림차순.
 */
export function applyRules(
  tx: ClassifyInput,
  rules: UserCategoryRule[],
): CategoryKey | null {
  const hasAmountCond = (r: UserCategoryRule) =>
    r.amountMin != null || r.amountMax != null;

  const sorted = rules
    .filter((r) => r.enabled)
    .sort((a, b) => {
      // 1) 금액 조건 있는 룰이 더 구체적 → 우선
      const ha = hasAmountCond(a), hb = hasAmountCond(b);
      if (ha !== hb) return ha ? -1 : 1;
      // 2) exact > contains
      if (a.matchType !== b.matchType) return a.matchType === 'exact' ? -1 : 1;
      // 3) priority 높은 것 우선
      if (a.priority !== b.priority) return b.priority - a.priority;
      // 4) 같은 우선순위면 패턴이 길수록(더 구체적) 우선
      return b.pattern.length - a.pattern.length;
    });
  for (const r of sorted) {
    if (matchesRule(tx, r)) return r.categoryKey;
  }
  return null;
}

/**
 * 매칭된 룰을 반환 (UI 표시용). 없으면 null.
 */
export function findMatchedRule(
  tx: ClassifyInput,
  rules: UserCategoryRule[],
): UserCategoryRule | null {
  const hasAmountCond = (r: UserCategoryRule) =>
    r.amountMin != null || r.amountMax != null;

  const sorted = rules
    .filter((r) => r.enabled)
    .sort((a, b) => {
      const ha = hasAmountCond(a), hb = hasAmountCond(b);
      if (ha !== hb) return ha ? -1 : 1;
      if (a.matchType !== b.matchType) return a.matchType === 'exact' ? -1 : 1;
      if (a.priority !== b.priority) return b.priority - a.priority;
      return b.pattern.length - a.pattern.length;
    });
  for (const r of sorted) {
    if (matchesRule(tx, r)) return r;
  }
  return null;
}

/**
 * 최종 카테고리 결정 — 우선순위:
 *   1순위: 트랜잭션별 수동 수정값 — 사용자가 그 한 건을 직접 바꾼 값은
 *          어떤 규칙보다도 우선한다 (개별 거래 override가 항상 이긴다).
 *   2순위: 개별 규칙 (counterparty / memo 기반) — 가장 구체적인 자동 규칙
 *   3순위: 카드/계좌별 기본 분류 (bank 기반 규칙) — 폴백 기본값
 *   4순위: 키워드 자동분류
 */
export function resolveCategory(
  tx: ClassifyInput,
  manualCategory: string | null | undefined,
  rules: UserCategoryRule[],
): CategoryKey {
  const specificRules = rules.filter((r) => r.matchField !== 'bank');
  const bankRules    = rules.filter((r) => r.matchField === 'bank');

  // 1순위: 트랜잭션별 수동 수정 (규칙이 걸려 있어도 개별 변경이 이긴다)
  if (manualCategory && manualCategory in CATEGORY_INDEX) {
    return manualCategory as CategoryKey;
  }

  // 2순위: counterparty / memo 규칙
  const ruled = applyRules(tx, specificRules);
  if (ruled) return ruled;

  // 3순위: 카드/계좌별 기본 분류
  const bankRuled = applyRules(tx, bankRules);
  if (bankRuled) return bankRuled;

  // 키워드 자체분류 제거 — 사용자가 만든 규칙/수동분류만 적용.
  // 규칙·수동에 걸리지 않은 거래는 모두 미분류(etc)로 남는다.
  return 'etc';
}

const CATEGORY_INDEX: Record<string, true> = CATEGORIES.reduce(
  (acc, c) => {
    acc[c.key] = true;
    return acc;
  },
  {} as Record<string, true>,
);
