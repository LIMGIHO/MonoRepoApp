import React from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import AppNavigator from './navigation/AppNavigator';
import AppProvider from './providers/AppProvider';
import AuthProvider from './providers/AuthProvider';
import SubscriptionProvider from './providers/SubscriptionProvider';
import { BannerAd } from '@packages/lib/ads/banner';

const BANNER_HEIGHT = 80;

const AppRoot: React.FC = () => (
  <SafeAreaProvider>
    <AppProvider>
      <AuthProvider>
        <SubscriptionProvider>
          <SafeAreaView style={styles.safeArea}>
            <StatusBar barStyle="dark-content" />
            <View style={styles.content}>
              <AppNavigator />
            </View>
            <View style={styles.adContainer}>
              <BannerAd placement="global_bottom" style={styles.banner} />
            </View>
          </SafeAreaView>
        </SubscriptionProvider>
      </AuthProvider>
    </AppProvider>
  </SafeAreaProvider>
);

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  content: {
    flex: 1,
    paddingBottom: BANNER_HEIGHT,
  },
  adContainer: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 12,
  },
  banner: {
    height: BANNER_HEIGHT - 16,
  },
});

export default AppRoot;
