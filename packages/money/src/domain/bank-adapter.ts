import type { RawTransaction } from './transaction';

export interface BankAdapter {
  id: string;
  name: string;
  matches(url: string): boolean;
  parse(doc: Document): RawTransaction[];
}
