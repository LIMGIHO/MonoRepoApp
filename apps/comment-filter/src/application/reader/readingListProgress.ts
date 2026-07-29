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
