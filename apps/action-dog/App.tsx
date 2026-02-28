import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ActionDogGameScreen } from './src/presentation/screens/ActionDogGameScreen';

export default function App() {
  return (
    <SafeAreaProvider>
      <ActionDogGameScreen />
    </SafeAreaProvider>
  );
}
