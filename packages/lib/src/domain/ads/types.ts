export type AdProvider = 'admob' | 'kakao';

export type InterstitialOptions = {
  unitId: string;
  requestNonPersonalizedAdsOnly?: boolean;
};

export type InterstitialHandle = {
  isSupported: boolean;
  isLoaded: boolean;
  isClosed: boolean;
  error: Error | null;
  load: () => void;
  show: () => Promise<void>;
};

export type RewardedOptions = {
  unitId: string;
  requestNonPersonalizedAdsOnly?: boolean;
};

export type RewardedHandle = {
  isSupported: boolean;
  isLoaded: boolean;
  isClosed: boolean;
  isEarnedReward: boolean;
  error: Error | null;
  load: () => void;
  show: () => Promise<void>;
};
