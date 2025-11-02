import type { SupportTicketPayload } from '@packages/lib/support';

export type { SupportTicketPayload };

export interface SupportTicketRepository {
  saveTicket(payload: SupportTicketPayload): Promise<string>;
}
