export type CoachModelStatus = 'AVAILABLE' | 'DOWNLOADABLE' | 'DOWNLOADING' | 'UNAVAILABLE';

export type CoachAvailability = {
  available: boolean;
  downloadable: boolean;
};

export const toCoachAvailability = (status: CoachModelStatus): CoachAvailability => ({
  available: status === 'AVAILABLE',
  downloadable: status === 'DOWNLOADABLE',
});
