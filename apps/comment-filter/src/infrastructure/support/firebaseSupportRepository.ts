import { saveSupportTicket as saveSupportTicketFromLib } from '@comment-filter/lib/support';

import type {
  SupportTicketPayload,
  SupportTicketRepository,
} from '../../domain/support/supportTicket';

export const firebaseSupportRepository: SupportTicketRepository = {
  saveTicket(payload: SupportTicketPayload) {
    return saveSupportTicketFromLib(payload);
  },
};
