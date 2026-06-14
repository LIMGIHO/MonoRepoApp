// 수집 작업(Job) 상태 — 확장의 chrome.storage.local 'orchestration' 을 GM_setValue 로 대체.
// GM 저장소는 같은 유저스크립트가 도는 모든 탭/도메인에서 공유되고 영속된다.
// → 머니북 탭에서 만든 Job 을 은행 탭의 스크립트가 읽을 수 있다(크로스 도메인).

export type Bank = 'woori' | 'shinhan' | 'naverpay';
export type MonthItem = { year: number; month: number };

export interface Job {
  active: boolean;
  bank: Bank;
  startedAt: number;
  returnUrl: string;
  months: MonthItem[];
  monthIndex: number;
  year: number;
  month: number;
  accessToken: string;
  refreshToken: string;
  querySent?: boolean;
  querySentAt?: number;
  status?: 'running' | 'done';
  total?: number;
  inserted?: number;
}

const JOB_KEY = 'mb_job';

export function getJob(): Job | undefined {
  return GM_getValue<Job | undefined>(JOB_KEY, undefined);
}

export function setJob(job: Job): void {
  GM_setValue(JOB_KEY, job);
}

export function patchJob(patch: Partial<Job>): Job | undefined {
  const cur = getJob();
  if (!cur) return undefined;
  const next = { ...cur, ...patch };
  setJob(next);
  return next;
}

export function clearJob(): void {
  GM_deleteValue(JOB_KEY);
}

/** GM 저장소 변경 구독 (다른 탭에서의 변경도 수신) */
export function onJobChange(cb: (job: Job | undefined) => void): number {
  return GM_addValueChangeListener(JOB_KEY, (_k, _old, next) => {
    cb((next as Job | undefined) ?? undefined);
  });
}

export const BANK_URL: Record<Bank, string> = {
  woori: 'https://spib.wooribank.com/pib/Dream?withyou=PSINQ0028',
  shinhan: 'https://bank.shinhan.com/index.jsp#010101100010',
  naverpay: 'https://pay.naver.com/paymoney/history',
};
