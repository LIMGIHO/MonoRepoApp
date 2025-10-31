import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import useAuth from '../hooks/useAuth';
import LoginScreen from '../screens/LoginScreen';
import TimelineScreen from '../screens/TimelineScreen';
import EntryEditorScreen from '../screens/EntryEditorScreen';
import EntryDetailScreen from '../screens/EntryDetailScreen';
import SubscriptionScreen from '../screens/SubscriptionScreen';
import { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const AuthenticatedStack: React.FC = () => (
  <Stack.Navigator id={undefined} screenOptions={{ headerTitleAlign: 'center' }}>
    <Stack.Screen
      name="Timeline"
      component={TimelineScreen}
      options={{ title: 'PictureDiary' }}
    />
    <Stack.Screen
      name="EntryEditor"
      component={EntryEditorScreen}
      options={{ title: '새 일기 작성' }}
    />
    <Stack.Screen
      name="EntryDetail"
      component={EntryDetailScreen}
      options={{ title: '일기 상세' }}
    />
    <Stack.Screen
      name="Subscription"
      component={SubscriptionScreen}
      options={{ title: '프리미엄' }}
    />
  </Stack.Navigator>
);

const UnauthenticatedStack: React.FC = () => (
  <Stack.Navigator id={undefined} screenOptions={{ headerTitleAlign: 'center' }}>
    <Stack.Screen
      name="Login"
      component={LoginScreen}
      options={{ headerShown: false }}
    />
  </Stack.Navigator>
);

const AppNavigator: React.FC = () => {
  const { isAuthenticated } = useAuth();

  return (
    <NavigationContainer>
      {isAuthenticated ? <AuthenticatedStack /> : <UnauthenticatedStack />}
    </NavigationContainer>
  );
};

export default AppNavigator;
