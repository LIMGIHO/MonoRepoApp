import type { SupportTicketPayload } from '@comment-filter/lib/support';

export type { SupportTicketPayload };

export interface SupportTicketRepository {
  saveTicket(payload: SupportTicketPayload): Promise<string>;
}
