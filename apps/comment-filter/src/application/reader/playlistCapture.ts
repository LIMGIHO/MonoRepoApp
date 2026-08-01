export type CapturedPlaylistItem = {
  publishedAt?: number;
  visualTop?: number;
};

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

export function markCapturedPlaylistItem(capturedUrls: string[], url: string): string[] {
  return capturedUrls.includes(url) ? capturedUrls : [...capturedUrls, url];
}
