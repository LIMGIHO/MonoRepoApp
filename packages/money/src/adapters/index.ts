import type { BankAdapter } from '../domain/bank-adapter';
import { wooriBankAdapter } from './woori-bank';
import { shinhanBankAdapter } from './shinhan-bank';

export const ADAPTERS: BankAdapter[] = [wooriBankAdapter, shinhanBankAdapter];

export function findAdapter(url: string): BankAdapter | undefined {
  return ADAPTERS.find((a) => a.matches(url));
}

export { wooriBankAdapter, shinhanBankAdapter };
export { parseNaverPayResponse, extractNaverPayItems, naverPayAdapter } from './naver-pay';
