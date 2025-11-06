import React from 'react';
import { StyleSheet, View, Text, StyleProp, ViewStyle } from 'react-native';

export type AdRewardType = 'unlock_date' | 'bonus_words' | 'premium_feature';
export interface AdReward {
  type: AdRewardType;
  amount: number;
  metadata?: Record<string, any>;
}

export type BannerProvider = 'google' | 'kakao';

export interface BannerAdProps {
  adUnitId: string;
  style?: StyleProp<ViewStyle>;
}

interface BannerAdapter {
  Component: React.ComponentType<BannerAdProps>;
  defaultAdUnitId?: string;
}

const GoogleBannerPlaceholder: React.FC<BannerAdProps> = ({ adUnitId }) => (
  <View style={[styles.bannerBase, styles.googleBanner]}>
    <Text style={styles.bannerText}>Google Banner ({adUnitId})</Text>
  </View>
);

const KakaoBannerPlaceholder: React.FC<BannerAdProps> = ({ adUnitId }) => (
  <View style={[styles.bannerBase, styles.kakaoBanner]}>
    <Text style={styles.bannerText}>Kakao Banner ({adUnitId})</Text>
  </View>
);

const bannerAdapters: Record<BannerProvider, BannerAdapter> = {
  google: {
    Component: GoogleBannerPlaceholder,
    defaultAdUnitId: 'ca-app-pub-xxxxxxxxxxxxxxxx/banner-test',
  },
  kakao: {
    Component: KakaoBannerPlaceholder,
    defaultAdUnitId: 'kakao-banner-test',
  },
};

export function getBannerAdapter(provider: BannerProvider): BannerAdapter | undefined {
  return bannerAdapters[provider];
}

export async function showRewardedAd(): Promise<AdReward> {
  console.log('📺 [AdService] Showing rewarded ad...');
  return new Promise((resolve) => {
    setTimeout(() => {
      const reward: AdReward = {
        type: 'unlock_date',
        amount: 1,
      };
      console.log('✅ [AdService] Ad completed, reward granted:', reward);
      resolve(reward);
    }, 2000);
  });
}

export async function showInterstitialAd(): Promise<void> {
  console.log('📺 [AdService] Showing interstitial ad (placeholder)...');
  await new Promise(resolve => setTimeout(resolve, 1500));
}

export async function isAdAvailable(type: 'rewarded' | 'interstitial' = 'rewarded'): Promise<boolean> {
  console.log(`ℹ️ [AdService] Checking availability for ${type} ad`);
  return true;
}

export async function checkDailyAdLimit(date: string): Promise<{
  canWatch: boolean;
  watched: number;
  limit: number;
}> {
  const dailyLimit = 10;
  const watchedToday = 0;
  return {
    canWatch: watchedToday < dailyLimit,
    watched: watchedToday,
    limit: dailyLimit,
  };
}

const styles = StyleSheet.create({
  bannerBase: {
    height: 50,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    marginVertical: 4,
  },
  googleBanner: {
    backgroundColor: '#E8F1FF',
  },
  kakaoBanner: {
    backgroundColor: '#FFF3CD',
  },
  bannerText: {
    fontSize: 12,
    color: '#333',
  },
});
