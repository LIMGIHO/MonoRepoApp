import type { SupportTicketPayload, SupportTicketRepository } from '../../domain/support/supportTicket';
import { firebaseSupportRepository } from '../../infrastructure/support/firebaseSupportRepository';

export async function submitSupportTicket(
  payload: SupportTicketPayload,
  repository: SupportTicketRepository = firebaseSupportRepository,
): Promise<string> {
  if (!payload.content.trim()) {
    throw new Error('요청 내용을 입력해 주세요.');
  }

  return repository.saveTicket(payload);
}
