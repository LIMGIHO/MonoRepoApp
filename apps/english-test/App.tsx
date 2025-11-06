import React, { useCallback, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, useColorScheme } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import * as WebBrowser from 'expo-web-browser';
import { useFonts } from 'expo-font';
import FontAwesome from '@expo/vector-icons/FontAwesome';

import RootNavigator from './src/interfaces/navigation/RootNavigator';
import Colors from '@shared/constants/Colors';
import { useAppStore } from '@application/store';
import { initializeApp } from '@application/services/initService';
import { useAnalytics } from '@interfaces/hooks/useAnalytics';

WebBrowser.maybeCompleteAuthSession();
SplashScreen.preventAutoHideAsync().catch(() => undefined);

export default function App() {
  const colorScheme = useColorScheme();
  const {
    isInitialized,
    isInitializing,
    initError,
    setInitialized,
    setInitializing,
    setInitError,
  } = useAppStore();

  const [fontsLoaded] = useFonts({
    SpaceMono: require('./assets/fonts/SpaceMono-Regular.ttf'),
    ...FontAwesome.font,
  });

  useAnalytics();

  useEffect(() => {
    if (isInitialized || isInitializing || initError) {
      return;
    }

    setInitializing(true);
    (async () => {
      try {
        await initializeApp();
        setInitialized(true);
      } catch (error) {
        console.error('[App] 초기화 실패', error);
        const message =
          error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.';
        setInitError(message);
      } finally {
        setInitializing(false);
      }
    })();
  }, [isInitialized, isInitializing, initError, setInitializing, setInitialized, setInitError]);

  useEffect(() => {
    if (fontsLoaded && (isInitialized || initError)) {
      SplashScreen.hideAsync().catch(() => undefined);
    }
  }, [fontsLoaded, initError, isInitialized]);

  const handleRetry = useCallback(() => {
    setInitError(null);
  }, [setInitError]);

  const theme = colorScheme === 'dark' ? DarkTheme : DefaultTheme;

  if (initError) {
    const colors = Colors[colorScheme ?? 'light'];
    return (
      <SafeAreaProvider>
        <View style={[styles.errorContainer, { backgroundColor: colors.background }]}>
          <Text style={[styles.errorTitle, { color: colors.text }]}>앱을 준비하지 못했어요</Text>
          <Text style={[styles.errorMessage, { color: colors.textSecondary }]}>
            {initError}
          </Text>
          <TouchableOpacity style={[styles.retryButton, { backgroundColor: colors.tint }]} onPress={handleRetry}>
            <Text style={styles.retryButtonText}>다시 시도</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!fontsLoaded || !isInitialized) {
    return null;
  }

  return (
    <SafeAreaProvider>
      <NavigationContainer theme={theme}>
        <RootNavigator />
      </NavigationContainer>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  errorContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '600',
    marginBottom: 8,
  },
  errorMessage: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 20,
  },
  retryButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 999,
  },
  retryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '600',
  },
});
