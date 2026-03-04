import * as React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NavigationContainer } from '@react-navigation/native';
import Constants from 'expo-constants';
import { StyleSheet, Text, View } from 'react-native';
import { update } from '@packages/lib';

import RootNavigator from './src/interfaces/navigation/rootNavigator';

export default function App() {
  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const defaultUpdatePolicyUrl = 'https://limgiho.github.io/privacy-pages/comment-filter/version.json';
  const policyUrlFromExtra = typeof extra.updatePolicyUrl === 'string' ? extra.updatePolicyUrl.trim() : '';
  const policyUrl = policyUrlFromExtra.length > 0 ? policyUrlFromExtra : defaultUpdatePolicyUrl;
  const currentVersion = Constants.expoConfig?.version ?? '0.0.0';

  update.useUpdatePrompt({
    currentVersion,
    policyUrl,
    fallbackPolicy: {
      storeUrl: 'https://play.google.com/store/apps/details?id=com.giholim.commentfilter',
      title: '업데이트 안내',
      optionalMessage: '새 버전이 있어요. 업데이트하면 더 안정적으로 사용할 수 있어요.',
      forceMessage: '원활한 사용을 위해 최신 버전으로 업데이트해 주세요.',
    },
    onError: (error) => {
      console.warn('[UpdatePrompt] check failed', error);
    },
  });

  return (
    <SafeAreaProvider>
      <NavigationContainer>
        <RootNavigator />
      </NavigationContainer>
      <View pointerEvents="none" style={styles.versionBadge}>
        <Text style={styles.versionText}>v{currentVersion}</Text>
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  versionBadge: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  versionText: {
    color: '#E5E7EB',
    fontSize: 11,
    fontWeight: '600',
  },
});
