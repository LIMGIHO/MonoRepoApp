import 'react-native-gesture-handler';

import React, { useMemo } from 'react';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { FontAwesome5 } from '@expo/vector-icons';

import { AuthProviderComponent, useAuthContext } from './src/application/contexts/AuthContext';
import { ProgramProvider } from './src/application/contexts/ProgramContext';
import { ProfileProvider } from './src/application/contexts/ProfileContext';
import { AccessibilityProvider } from './src/application/contexts/AccessibilityContext';
import { WorkoutLogProvider } from './src/application/contexts/WorkoutLogContext';
import { LoginScreen } from './src/presentation/screens/LoginScreen';
import { ProgramListScreen } from './src/presentation/screens/program-list/ProgramListScreen';
import { ProgramEditorScreen } from './src/presentation/screens/ProgramEditorScreen';
import { ProfileSettingsScreen } from './src/presentation/screens/ProfileSettingsScreen';
import { AccessibilitySettingsScreen } from './src/presentation/screens/AccessibilitySettingsScreen';
import { WorkoutLogScreen } from './src/presentation/screens/WorkoutLogScreen';
import { RecordHistoryScreen } from './src/presentation/screens/RecordHistoryScreen';
import { AnalysisScreen } from './src/presentation/screens/AnalysisScreen';
import { CommunityScreen } from './src/presentation/screens/CommunityScreen';
import type { AppTabParamList, RootStackParamList } from './src/presentation/navigation/types';
import { ProgramSharingProvider } from './src/application/contexts/ProgramSharingContext';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();

const TabIcon = ({ name, color }: { name: React.ComponentProps<typeof FontAwesome5>['name']; color: string }) => (
  <FontAwesome5 name={name} size={20} color={color} />
);

const MainTabNavigator: React.FC = () => (
  <Tab.Navigator
    initialRouteName="Home"
    screenOptions={{
      headerStyle: { backgroundColor: '#050607' },
      headerTitleStyle: { color: '#FFFFFF' },
      headerTintColor: '#E0E7FF',
      tabBarStyle: { backgroundColor: '#050607' },
      tabBarActiveTintColor: '#27AE60',
      tabBarInactiveTintColor: '#6B7280',
    }}
  >
    <Tab.Screen
      name="Home"
      component={ProgramListScreen}
      options={{
        title: '홈',
        tabBarIcon: ({ color }) => <TabIcon name="home" color={color} />,
      }}
    />
    <Tab.Screen
      name="History"
      component={RecordHistoryScreen}
      options={{
        title: '기록/캘린더',
        tabBarIcon: ({ color }) => <TabIcon name="book" color={color} />,
      }}
    />
    <Tab.Screen
      name="Analysis"
      component={AnalysisScreen}
      options={{
        title: '분석',
        tabBarIcon: ({ color }) => <TabIcon name="chart-line" color={color} />,
      }}
    />
    <Tab.Screen
      name="Community"
      component={CommunityScreen}
      options={{
        title: '커뮤니티',
        tabBarIcon: ({ color }) => <TabIcon name="users" color={color} />,
      }}
    />
  </Tab.Navigator>
);

const RootNavigator: React.FC = () => {
  const { user } = useAuthContext();

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#050607' },
        headerTitleStyle: { color: '#FFFFFF' },
        headerTintColor: '#E0E7FF',
        contentStyle: { backgroundColor: '#050607' },
      }}
    >
      {user ? (
        <>
          <Stack.Screen name="MainTabs" component={MainTabNavigator} options={{ headerShown: false }} />
          <Stack.Screen
            name="ProgramEditor"
            component={ProgramEditorScreen}
            options={({ route }) => ({
              title: route.params?.programId ? '프로그램 편집' : '새 프로그램',
            })}
          />
          <Stack.Screen
            name="WorkoutLog"
            component={WorkoutLogScreen}
            options={{ title: '운동 기록' }}
          />
          <Stack.Screen name="ProfileSettings" component={ProfileSettingsScreen} options={{ title: '프로필 관리' }} />
          <Stack.Screen
            name="AccessibilitySettings"
            component={AccessibilitySettingsScreen}
            options={{ title: '접근성 설정' }}
          />
        </>
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      )}
    </Stack.Navigator>
  );
};

export default function App(): React.ReactElement {
  const navigationTheme = useMemo(
    () => ({
      ...DarkTheme,
      colors: {
        ...DarkTheme.colors,
        background: '#050607',
        card: '#050607',
        border: '#111827',
        text: '#F9FAFB',
        primary: '#27AE60',
      },
    }),
    []
  );

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProviderComponent>
          <ProfileProvider>
            <AccessibilityProvider>
              <ProgramProvider>
                <ProgramSharingProvider>
                  <WorkoutLogProvider>
                    <NavigationContainer theme={navigationTheme}>
                      <StatusBar style="light" backgroundColor="#050607" translucent={false} />
                      <RootNavigator />
                    </NavigationContainer>
                  </WorkoutLogProvider>
                </ProgramSharingProvider>
              </ProgramProvider>
            </AccessibilityProvider>
          </ProfileProvider>
        </AuthProviderComponent>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
