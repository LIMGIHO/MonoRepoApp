export function getReadingListItemProgress(input: {
  isPlaying: boolean;
  itemIndex: number;
  currentIndex: number;
  currentUtteranceIndex: number;
  currentUtteranceCount: number;
}): { isActive: boolean; progress: number } {
  const isActive = input.isPlaying && input.itemIndex === input.currentIndex;
  if (!isActive || input.currentUtteranceCount <= 0) return { isActive: false, progress: 0 };

  return {
    isActive: true,
    progress: Math.min(1, Math.max(0, input.currentUtteranceIndex / input.currentUtteranceCount)),
  };
}

export function getReadingListItemAction(isActive: boolean): { icon: '▶' | '■'; label: string } {
  return isActive ? { icon: '■', label: '낭독 중지' } : { icon: '▶', label: '이 글부터 재생' };
}
