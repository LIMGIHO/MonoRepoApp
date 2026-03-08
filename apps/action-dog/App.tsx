import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ActionDogGameScreen } from './src/presentation/screens/ActionDogGameScreen';
import { ActionDogStartScreen } from './src/presentation/screens/ActionDogStartScreen';

export default function App() {
  const [started, setStarted] = React.useState(false);

  return (
    <SafeAreaProvider>
      {started ? <ActionDogGameScreen /> : <ActionDogStartScreen onStart={() => setStarted(true)} />}
    </SafeAreaProvider>
  );
}
