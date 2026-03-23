import mobileAds, { MaxAdContentRating } from 'react-native-google-mobile-ads';

let initPromise: Promise<void> | null = null;

export function initAds() {
  if (!initPromise) {
    initPromise = mobileAds()
      .setRequestConfiguration({
        maxAdContentRating: MaxAdContentRating.PG,
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
      })
      .then(() => mobileAds().initialize())
      .then(() => {
        console.log('[ADMOB] initialized with PG content rating');
      });
  }
  return initPromise;
}
