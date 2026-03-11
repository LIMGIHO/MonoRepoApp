import Constants from 'expo-constants';
import { Platform } from 'react-native';

export const SUPABASE_URL = 'https://tpmnxbvhcebwlunfayll.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRwbW54YnZoY2Vid2x1bmZheWxsIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NjQzMjkwODksImV4cCI6MjA3OTkwNTA4OX0.Xzspv_VEKdJF1DNnh9vSri6sFWd7hHYqm6Pyy_wV66s';

type ExtraRevenueCat = {
  androidApiKey?: string;
};

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
const revenueCatExtra = (extra.revenueCat ?? {}) as ExtraRevenueCat;
const androidRevenueCatApiKey =
  revenueCatExtra.androidApiKey?.trim() || process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY?.trim() || '';

if (__DEV__ && Platform.OS === 'android' && !androidRevenueCatApiKey) {
  console.warn('[env] RevenueCat Android API key is missing. Set expo.extra.revenueCat.androidApiKey in app.json.');
}

export const REVENUECAT_API_KEY = Platform.OS === 'android' ? androidRevenueCatApiKey : '';
