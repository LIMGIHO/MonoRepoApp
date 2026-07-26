export type CoachModelStatus = 'AVAILABLE' | 'DOWNLOADABLE' | 'DOWNLOADING' | 'PREPARING' | 'UNAVAILABLE';

export type CoachAvailability = {
  available: boolean;
  downloadable: boolean;
};

export const toCoachAvailability = (status: CoachModelStatus): CoachAvailability => ({
  available: status === 'AVAILABLE',
  downloadable: status === 'DOWNLOADABLE',
});

export const shouldShowCoachEntry = (status: CoachModelStatus | undefined): boolean => (
  status === 'AVAILABLE' || status === 'DOWNLOADABLE' || status === 'DOWNLOADING' || status === 'PREPARING'
);

export const shouldStartCoachModelDownload = (status: CoachModelStatus, isWifiConnected: boolean): boolean => (
  status === 'DOWNLOADABLE' && isWifiConnected
);
