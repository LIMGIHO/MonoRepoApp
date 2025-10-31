import React, { useMemo } from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { getBannerAdConfig, AdProvider } from '../../config/ads';

type Props = {
  placement: string;
  style?: ViewStyle;
};

const BannerAd: React.FC<Props> = ({ placement, style }) => {
  const config = useMemo(() => getBannerAdConfig(placement), [placement]);

  const renderPlaceholder = (providerLabel: string) => (
    <View style={[styles.placeholder, style]}>
      <Text style={styles.placeholderLabel}>{providerLabel}</Text>
      <Text style={styles.placeholderText}>{config.placeholderText}</Text>
      {config.unitId ? <Text style={styles.unitText}>unit: {config.unitId}</Text> : null}
    </View>
  );

  const providerRenderers: Record<AdProvider, () => React.ReactElement | null> = {
    google: () => renderPlaceholder('Google Banner'),
    kakao: () => renderPlaceholder('Kakao Banner'),
    mock: () => renderPlaceholder('Mock Banner'),
  };

  const renderer = providerRenderers[config.provider] ?? providerRenderers.mock;
  return renderer();
};

const styles = StyleSheet.create({
  placeholder: {
    height: 64,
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
