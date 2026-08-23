export function getReadingListItemActionLabels(title: string, isPaused = false) {
  return {
    play: isPaused ? `${title} 낭독 재개` : `${title} 읽기`,
    open: `${title} 원문 열기`,
  };
}
