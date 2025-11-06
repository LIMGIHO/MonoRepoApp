import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { BannerProvider, getBannerAdapter } from '@application/services/Ads/adService';

interface BannerAdSlotProps {
  provider?: BannerProvider;
  adUnitId?: string;
  style?: StyleProp<ViewStyle>;
}

export const BannerAdSlot: React.FC<BannerAdSlotProps> = ({
  provider = 'google',
  adUnitId,
  style,
}) => {
  const adapter = getBannerAdapter(provider);
  if (!adapter) {
    return null;
  }
  const BannerComponent = adapter.Component;
  return (
    <View style={style}>
      <BannerComponent adUnitId={adUnitId ?? adapter.defaultAdUnitId ?? 'test-banner'} />
    </View>
  );
};
