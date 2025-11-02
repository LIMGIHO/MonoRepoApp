import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { StyleProp, ViewStyle } from 'react-native';

import type { BannerAdConfig, BannerAdProvider } from '../../domain/ads/types';
import { getBannerAdConfig } from '../../infrastructure/ads/bannerConfig';

export type BannerAdProps = {
  placement: string;
  style?: StyleProp<ViewStyle>;
  renderers?: Partial<Record<BannerAdProvider, (config: BannerAdConfig) => React.ReactElement | null>>;
};

const DEFAULT_HEIGHT = 64;

const defaultRenderer = (providerLabel: string, config: BannerAdConfig, style?: StyleProp<ViewStyle>) => (
  <View style={[styles.placeholder, style]}>
    <Text style={styles.placeholderLabel}>{providerLabel}</Text>
    <Text style={styles.placeholderText}>{config.placeholderText}</Text>
    {config.unitId ? <Text style={styles.unitText}>unit: {config.unitId}</Text> : null}
  </View>
);

const defaultRenderers: Record<BannerAdProvider, (config: BannerAdConfig, style?: StyleProp<ViewStyle>) => React.ReactElement | null> = {
  google: (config, style) => defaultRenderer('Google Banner', config, style),
  kakao: (config, style) => defaultRenderer('Kakao Banner', config, style),
  mock: (config, style) => defaultRenderer('Mock Banner', config, style),
};

export const BannerAd: React.FC<BannerAdProps> = ({ placement, style, renderers }) => {
  const config = useMemo(() => getBannerAdConfig(placement), [placement]);

  const combinedRenderers: Record<BannerAdProvider, (config: BannerAdConfig) => React.ReactElement | null> = {
    google: (cfg) => renderers?.google?.(cfg) ?? defaultRenderers.google(cfg, style),
    kakao: (cfg) => renderers?.kakao?.(cfg) ?? defaultRenderers.kakao(cfg, style),
    mock: (cfg) => renderers?.mock?.(cfg) ?? defaultRenderers.mock(cfg, style),
  };

  const renderer = combinedRenderers[config.provider] ?? combinedRenderers.mock;
  return renderer(config);
};

const styles = StyleSheet.create({
  placeholder: {
    height: DEFAULT_HEIGHT,
    borderRadius: 12,
    backgroundColor: '#e5e7eb',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  placeholderLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1f2937',
  },
  placeholderText: {
    fontSize: 13,
    color: '#4b5563',
  },
  unitText: {
    marginTop: 4,
    fontSize: 11,
    color: '#9ca3af',
  },
});

export default BannerAd;
