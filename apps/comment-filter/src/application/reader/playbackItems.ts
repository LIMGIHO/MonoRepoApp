import { buildSpeechQueueFromContent } from '../../domain/reader/speechRules';
import type { TtsPlaybackItem } from '../../infrastructure/speech/androidTtsGateway';

export function buildSinglePlaybackItem(input: {
  id: string;
  title: string;
  content: string;
}): TtsPlaybackItem | null {
  const utterances = buildSpeechQueueFromContent(input.content).map((part) => part.text);
  return utterances.length ? { id: input.id, title: input.title, utterances } : null;
}
