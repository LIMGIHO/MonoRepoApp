export const getDownloadPercent = (bytesDownloaded: number, bytesTotal: number): number => {
  if (bytesTotal <= 0) return 0;
  return Math.min(100, Math.round((bytesDownloaded / bytesTotal) * 100));
};

export const formatDownloadSize = (bytes: number): string => `${Math.max(0, bytes) / (1024 * 1024) < 0.05 ? '0' : (Math.max(0, bytes) / (1024 * 1024)).toFixed(1)} MB`;
