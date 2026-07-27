import type { CoachContext } from './coachContext';
import { buildCoachPrompt } from './buildCoachPrompt';

export type CoachRequestInput = {
  historySharingEnabled: boolean;
  context: CoachContext;
  userMessage: string;
};

export type CoachRequest =
  | { kind: 'needs-history-sharing' }
  | { kind: 'ready'; prompt: string };

export const prepareCoachRequest = (input: CoachRequestInput): CoachRequest => {
  if (!input.historySharingEnabled) {
    return { kind: 'needs-history-sharing' };
  }
  return {
    kind: 'ready',
    prompt: buildCoachPrompt({ context: input.context, userMessage: input.userMessage }),
  };
};
