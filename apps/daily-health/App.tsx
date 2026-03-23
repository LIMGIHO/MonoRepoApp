import 'react-native-gesture-handler';

import React, { useEffect, useMemo } from 'react';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FontAwesome5 } from '@expo/vector-icons';

import { AuthProviderComponent, useAuthContext } from './src/application/contexts/AuthContext';
import { ProgramProvider } from './src/application/contexts/ProgramContext';
import { ProfileProvider } from './src/application/contexts/ProfileContext';
import { AccessibilityProvider } from './src/application/contexts/AccessibilityContext';
import { WorkoutLogProvider } from './src/application/contexts/WorkoutLogContext';
import { LoginScreen } from './src/presentation/screens/LoginScreen';
import { ProgramListScreen } from './src/presentation/screens/program-list/ProgramListScreen';
import { ProfileSettingsScreen } from './src/presentation/screens/ProfileSettingsScreen';
import { AccessibilitySettingsScreen } from './src/presentation/screens/AccessibilitySettingsScreen';
import { WorkoutLogScreen } from './src/presentation/screens/WorkoutLogScreen';
import { RecordHistoryScreen } from './src/presentation/screens/RecordHistoryScreen';
import AnalysisScreen from './src/presentation/screens/AnalysisScreen';
import { CommunityScreen } from './src/presentation/screens/CommunityScreen';
import type {
  AppTabParamList,
  RootStackParamList,
  HomeStackParamList,
  HistoryStackParamList,
  WorkoutStackParamList,
} from './src/presentation/navigation/types';
import { ProgramSharingProvider } from './src/application/contexts/ProgramSharingContext';
import { useWorkoutLogContext } from './src/application/contexts/WorkoutLogContext';
import { ProgramEditorScreen } from './src/presentation/screens/ProgramEditorScreen';
import { PremiumProvider } from './src/application/contexts/PremiumContext';
import { communityTabButtonRef } from './src/presentation/navigation/tabButtonRefs';
import { update } from '@packages/lib';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<AppTabParamList>();
const HomeStack = createNativeStackNavigator<HomeStackParamList>();
const HistoryStack = createNativeStackNavigator<HistoryStackParamList>();
const WorkoutStack = createNativeStackNavigator<WorkoutStackParamList>();

const TabIcon = ({ name, color }: { name: React.ComponentProps<typeof FontAwesome5>['name']; color: string }) => (
  <FontAwesome5 name={name} size={20} color={color} />
);

const HomeStackNavigator: React.FC = () => (
  <HomeStack.Navigator
    screenOptions={{
      headerStyle: { backgroundColor: '#050607' },
      headerTitleStyle: { color: '#FFFFFF' },
      headerTintColor: '#E0E7FF',
      contentStyle: { backgroundColor: '#050607' },
    }}
  >
    <HomeStack.Screen name="ProgramListHome" component={ProgramListScreen} options={{ title: '홈' }} />
  </HomeStack.Navigator>
);

const HistoryStackNavigator: React.FC = () => (
  <HistoryStack.Navigator
    screenOptions={{
      headerStyle: { backgroundColor: '#050607' },
      headerTitleStyle: { color: '#FFFFFF' },
      headerTintColor: '#E0E7FF',
      contentStyle: { backgroundColor: '#050607' },
    }}
  >
    <HistoryStack.Screen name="RecordHistory" component={RecordHistoryScreen} options={{ title: '캘린더' }} />
    <HistoryStack.Screen name="WorkoutLog" component={WorkoutLogScreen} options={{ title: '운동 기록' }} />
  </HistoryStack.Navigator>
);

const WorkoutStackNavigator: React.FC = () => {
  const { sessions } = useWorkoutLogContext();
  const inProgress = useMemo(
    () =>
      [...sessions]
        .filter((s) => s.status === 'in-progress')
        .sort((a, b) => (b.startedAt ?? 0) - (a.startedAt ?? 0))[0] ?? null,
    [sessions]
  );
  const initialParams = inProgress
    ? {
      programId: inProgress.programId,
      dayId: inProgress.dayId,
      date: inProgress.date,
    }
    : undefined;

  return (
    <WorkoutStack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: '#050607' },
        headerTitleStyle: { color: '#FFFFFF' },
        headerTintColor: '#E0E7FF',
        contentStyle: { backgroundColor: '#050607' },
      }}
    >
      <WorkoutStack.Screen
        name="WorkoutLog"
        component={WorkoutLogScreen}
        options={{ title: '운동 기록' }}
        initialParams={initialParams}
      />
    </WorkoutStack.Navigator>
  );
};

const MainTabNavigator: React.FC = () => (
  <Tab.Navigator
    initialRouteName="Home"
    screenOptions={{
      headerShown: false,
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
      component={HomeStackNavigator}
      options={{
        title: '홈',
        tabBarIcon: ({ color }) => <TabIcon name="home" color={color} />,
      }}
    />
    <Tab.Screen
      name="Workout"
      component={WorkoutStackNavigator}
      options={{
        title: '운동 기록',
        tabBarIcon: ({ color }) => <TabIcon name="dumbbell" color={color} />,
      }}
    />
    <Tab.Screen
      name="Calendar"
      component={HistoryStackNavigator}
      options={{
        title: '캘린더',
        tabBarIcon: ({ color }) => <TabIcon name="calendar" color={color} />,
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
        tabBarButton: (props) => (
          <Pressable
            {...props}
            ref={communityTabButtonRef as React.Ref<View>}
            collapsable={false}
          />
        ),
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
        [
          <Stack.Screen key="MainTabs" name="MainTabs" component={MainTabNavigator} options={{ headerShown: false }} />,
          <Stack.Screen
            key="ProgramEditor"
            name="ProgramEditor"
            component={ProgramEditorScreen}
            options={({ route }) => ({
              title: route.params?.programId ? '프로그램 편집' : '새 프로그램',
            })}
          />,
          <Stack.Screen
            key="ProfileSettings"
            name="ProfileSettings"
            component={ProfileSettingsScreen}
            options={{ title: '프로필 관리' }}
          />,
          <Stack.Screen
            key="AccessibilitySettings"
            name="AccessibilitySettings"
            component={AccessibilitySettingsScreen}
            options={{ title: '접근성 설정' }}
          />
        ]
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false }} />
      )}
    </Stack.Navigator>
  );
};

const VersionBadge: React.FC<{ currentVersion: string }> = ({ currentVersion }) => {
  const { user } = useAuthContext();
  const insets = useSafeAreaInsets();
  const bottomOffset = user ? Math.max(insets.bottom + 72, 84) : Math.max(insets.bottom + 12, 12);

  return (
    <View pointerEvents="none" style={[styles.versionBadge, { bottom: bottomOffset }]}>
      <Text style={styles.versionText}>v{currentVersion}</Text>
    </View>
  );
};

export default function App(): React.ReactElement {
  useEffect(() => {
    console.log('[App] __DEV__', __DEV__);
  }, []);

  const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;
  const defaultUpdatePolicyUrl = 'https://limgiho.github.io/privacy-pages/health-dog/version.json';
  const policyUrlFromExtra = typeof extra.updatePolicyUrl === 'string' ? extra.updatePolicyUrl.trim() : '';
  const policyUrl = policyUrlFromExtra.length > 0 ? policyUrlFromExtra : defaultUpdatePolicyUrl;
  const currentVersion = Constants.expoConfig?.version ?? '0.0.0';

  update.useUpdatePrompt({
    currentVersion,
    policyUrl,
    fallbackPolicy: {
      storeUrl: 'https://play.google.com/store/apps/details?id=com.healthdog.app',
      title: '업데이트 안내',
      optionalMessage: '새 버전이 있습니다. 업데이트 후 더 안정적으로 사용할 수 있어요.',
      forceMessage: '계속 사용하려면 최신 버전으로 업데이트해 주세요.',
    },
    requiredOpenStrategy: 'immediate',
    onError: (error) => {
      console.warn('[UpdatePrompt] check failed', error);
    },
  });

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
              <PremiumProvider>
                <ProgramProvider>
                  <ProgramSharingProvider>
                    <WorkoutLogProvider>
                      <NavigationContainer theme={navigationTheme}>
                        <StatusBar style="light" backgroundColor="#050607" translucent={false} />
                        <RootNavigator />
                      </NavigationContainer>
                      <VersionBadge currentVersion={currentVersion} />
                    </WorkoutLogProvider>
                  </ProgramSharingProvider>
                </ProgramProvider>
              </PremiumProvider>
            </AccessibilityProvider>
          </ProfileProvider>
        </AuthProviderComponent>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  versionBadge: {
    position: 'absolute',
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  versionText: {
    color: '#C7D2FE',
    fontSize: 11,
    fontWeight: '600',
  },
});
