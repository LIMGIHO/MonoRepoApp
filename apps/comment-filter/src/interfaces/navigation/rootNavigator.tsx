import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { RootStackParamList } from './types';

import BootstrapScreen from '../reader/screens/BootstrapScreen';
import LoginDecisionScreen from '../reader/screens/LoginDecisionScreen';
import ReaderWebViewScreen from '../reader/screens/ReaderWebViewScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

export default function RootNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }} initialRouteName="Bootstrap">
      <Stack.Screen name="Bootstrap" component={BootstrapScreen} />
      <Stack.Screen name="LoginDecision" component={LoginDecisionScreen} />
      <Stack.Screen name="Reader" component={ReaderWebViewScreen} />
    </Stack.Navigator>
  );
}
