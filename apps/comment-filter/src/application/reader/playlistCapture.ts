export type CapturedPlaylistItem = {
  publishedAt?: number;
  visualTop?: number;
};

export function filterNeighborPlaylistItems<T extends {
  isNeighbor?: boolean;
  isRecommended?: boolean;
  isNeighborReaction?: boolean;
  isSubscribed?: boolean;
}>(items: T[]): T[] {
  return items.filter(
    (item) =>
      item.isSubscribed === true &&
      item.isNeighbor !== false &&
      item.isRecommended !== true &&
      item.isNeighborReaction !== true
  );
}

export function shouldExcludeNonNeighborBlogPlaylist(input: {
  isDirectBlogHome: boolean;
  isNeighborPage?: boolean;
}): boolean {
  return input.isDirectBlogHome && input.isNeighborPage === false;
}

/**
 * 네이버 목록은 최신 글을 위에서 아래로 배치한다.
 * 링크 DOM 순서가 카드 내부 구조에 따라 섞일 수 있으므로, 카드의 화면상 위치를 기준으로 정렬한다.
 */
export function sortPlaylistItemsNewestFirst<T>(items: Array<T & CapturedPlaylistItem>): T[] {
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const aPublishedAt = Number.isFinite(a.item.publishedAt)
        ? a.item.publishedAt!
        : Number.NEGATIVE_INFINITY;
      const bPublishedAt = Number.isFinite(b.item.publishedAt)
        ? b.item.publishedAt!
        : Number.NEGATIVE_INFINITY;
      if (aPublishedAt !== bPublishedAt) return bPublishedAt - aPublishedAt;

      const aTop = Number.isFinite(a.item.visualTop) ? a.item.visualTop! : Number.POSITIVE_INFINITY;
      const bTop = Number.isFinite(b.item.visualTop) ? b.item.visualTop! : Number.POSITIVE_INFINITY;

      return aTop === bTop ? a.index - b.index : aTop - bTop;
    })
    .map(({ item }) => item);
}

/**
 * 네이버 피드는 화면을 떠났다가 돌아오면 일부 카드만 다시 렌더링할 수 있다.
 * 이번 스캔 결과를 우선하되, 앞선 스캔에서 이미 찾은 글도 남겨 목록이 줄지 않게 한다.
 */
export function mergePlaylistItemsNewestFirst<T extends CapturedPlaylistItem & { url: string }>(
  cachedItems: T[],
  refreshedItems: T[]
): T[] {
  const seen = new Set<string>();
  const uniqueItems = [...refreshedItems, ...cachedItems].filter((item) => {
    if (!item.url || seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
  return sortPlaylistItemsNewestFirst(uniqueItems);
}

export function appendPlaylistBatch<T extends CapturedPlaylistItem & { url: string }>(
  collectedItems: T[],
  nextBatch: T[]
): T[] {
  const knownUrls = new Set(collectedItems.map((item) => item.url));
  const newlyCollectedItems = sortPlaylistItemsNewestFirst(
    nextBatch.filter((item) => item.url && !knownUrls.has(item.url))
  );
  return [...collectedItems, ...newlyCollectedItems];
}

export function markCapturedPlaylistItem(capturedUrls: string[], url: string): string[] {
  return capturedUrls.includes(url) ? capturedUrls : [...capturedUrls, url];
}
