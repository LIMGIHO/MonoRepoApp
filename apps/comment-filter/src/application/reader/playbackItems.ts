import type { ReadingListState } from '../../domain/reader/readingList';
import { buildSpeechQueueFromContent } from '../../domain/reader/speechRules';
import type { TtsPlaybackItem } from '../../infrastructure/speech/androidTtsGateway';

/** 낭독할 본문이 없는 항목은 서비스 큐에서 제외한다. */
export function buildNativePlaybackItems(state: ReadingListState): TtsPlaybackItem[] {
  return state.items
    .map((item) => buildSinglePlaybackItem({ id: item.id, title: item.title, content: item.content }))
    .filter((item): item is TtsPlaybackItem => item !== null)
    .map((item, index) =>
      index === 0 ? item : { ...item, transitionCue: `다음 글입니다. ${item.title}.` }
    );
}

export function buildSinglePlaybackItem(input: {
  id: string;
  title: string;
  content: string;
}): TtsPlaybackItem | null {
  const utterances = buildSpeechQueueFromContent(input.content).map((part) => part.text);
  return utterances.length ? { id: input.id, title: input.title, utterances } : null;
}
