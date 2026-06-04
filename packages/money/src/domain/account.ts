export type AccountType = 'bank' | 'card' | 'pay';

export interface Account {
  id: string;
  userId: string;
  bank: string;
  accountNoMasked: string;
  type: AccountType;
  createdAt: string;
}
