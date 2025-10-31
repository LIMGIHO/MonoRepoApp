import mobileAds from 'react-native-google-mobile-ads';

let initPromise: Promise<void> | null = null;

export function initAds() {
  if (!initPromise) {
    initPromise = mobileAds().initialize().then(() => {
      console.log('[ADMOB] initialized');
    });
  }
  return initPromise;
}
