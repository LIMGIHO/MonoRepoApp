export type {
  SupportTicketPayload,
  SupportTicketRepository,
} from '../domain/support/types';

export {
  firebaseSupportRepository,
  saveSupportTicket,
} from '../infrastructure/support/firebaseSupportRepository';
