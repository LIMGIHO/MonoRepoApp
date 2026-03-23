export type AdProvider = 'admob' | 'kakao';

export type BannerAdProvider = 'google' | 'kakao' | 'mock';

export type BannerAdConfig = {
  provider: BannerAdProvider;
  unitId?: string;
  placeholderText: string;
};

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

export type RewardedInterstitialOptions = {
  unitId: string;
  requestNonPersonalizedAdsOnly?: boolean;
};

export type RewardedInterstitialHandle = {
  isSupported: boolean;
  isLoaded: boolean;
  isClosed: boolean;
  isEarnedReward: boolean;
  error: Error | null;
  load: () => void;
  show: () => Promise<void>;
};
