import { ExpoConfig } from 'expo/config';

const config: ExpoConfig = {
  name: 'Action Dog',
  slug: 'action-dog',
  version: '0.1.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  android: {
    edgeToEdgeEnabled: true,
    package: 'com.giholim.actiondog',
  },
  ios: {
    supportsTablet: false,
    bundleIdentifier: 'com.giholim.actiondog',
  },
  plugins: ['./plugins/with-android-keyevent'],
};

export default config;
