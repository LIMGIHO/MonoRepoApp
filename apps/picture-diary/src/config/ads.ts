import Constants from 'expo-constants';

export type AdProvider = 'google' | 'kakao' | 'mock';

type RawAdsConfig = {
  provider?: AdProvider;
  placeholderText?: string;
  unitIds?: Record<string, string | undefined>;
};

type BannerAdConfig = {
  provider: AdProvider;
  unitId?: string;
  placeholderText?: string;
};

const rawConfig: RawAdsConfig =
  ((Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.ads as RawAdsConfig | undefined) ?? {};

const defaultConfig: Required<Pick<BannerAdConfig, 'provider' | 'placeholderText'>> = {
  provider: 'mock',
  placeholderText: '광고 영역',
};

export const getBannerAdConfig = (placement: string): BannerAdConfig => {
  const provider = rawConfig.provider ?? defaultConfig.provider;
  const placeholderText = rawConfig.placeholderText ?? defaultConfig.placeholderText;
  const unitId = rawConfig.unitIds?.[placement];

  return {
    provider,
    unitId,
    placeholderText,
  };
};
