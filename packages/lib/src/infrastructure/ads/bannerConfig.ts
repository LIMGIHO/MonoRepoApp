import Constants from 'expo-constants';

import type { BannerAdConfig, BannerAdProvider } from '../../domain/ads/types';

type RawBannerConfig = {
  provider?: BannerAdProvider;
  placeholderText?: string;
  unitIds?: Record<string, string | undefined>;
};

const DEFAULT_CONFIG: Required<Pick<BannerAdConfig, 'provider' | 'placeholderText'>> = {
  provider: 'mock',
  placeholderText: '광고 영역',
};

const resolveRawConfig = (): RawBannerConfig => {
  const extra = Constants.expoConfig?.extra as Record<string, unknown> | undefined;
  if (!extra) {
    return {};
  }
  const adsConfig = extra.ads;
  if (!adsConfig || typeof adsConfig !== 'object') {
    return {};
  }
  return adsConfig as RawBannerConfig;
};

export const getBannerAdConfig = (placement: string): BannerAdConfig => {
  const rawConfig = resolveRawConfig();

  const provider = rawConfig.provider ?? DEFAULT_CONFIG.provider;
  const placeholderText = rawConfig.placeholderText ?? DEFAULT_CONFIG.placeholderText;
  const unitId = rawConfig.unitIds?.[placement];

  return {
    provider,
    placeholderText,
    unitId,
  };
};
