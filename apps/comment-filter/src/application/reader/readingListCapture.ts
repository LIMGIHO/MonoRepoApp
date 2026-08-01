const MAX_CONTENT_EXTRACTION_RETRIES = 10;

export function shouldRetryReadingListContentExtraction(retryCount: number): boolean {
  return retryCount < MAX_CONTENT_EXTRACTION_RETRIES;
}
