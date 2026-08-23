import 'react-native-gesture-handler';

import React, { useEffect, useMemo } from 'react';
import { StatusBar } from 'expo-status-bar';
import Constants from 'expo-constants';
import { NavigationContainer, DarkTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView as RootSafeAreaView } from 'react-native-safe-area-context';
import { FontAwesome5 } from '@expo/vector-icons';

import { AuthProviderComponent, useAuthContext } from './src/application/contexts/AuthContext';
import { StartModeProvider, useStartModeContext } from './src/application/contexts/StartModeContext';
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
import { ProgramCoachScreen } from './src/presentation/screens/ProgramCoachScreen';
import { PremiumProvider } from './src/application/contexts/PremiumContext';
import { communityTabButtonRef } from './src/presentation/navigation/tabButtonRefs';
import { update } from '@packages/lib';
import { BuildSeal } from '@packages/ui/native';
import { HourglassScreen } from './src/presentation/screens/HourglassScreen';
import { HourglassHistoryScreen } from './src/presentation/screens/HourglassHistoryScreen';
import { HourglassRunDetailScreen } from './src/presentation/screens/HourglassRunDetailScreen';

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
  const { user, initializing: authInitializing } = useAuthContext();
  const { mode, initializing: modeInitializing, selectMode } = useStartModeContext();

  useEffect(() => {
    if (!modeInitializing && mode === null && user) {
      selectMode('workout').catch((error) => {
        console.warn('[RootNavigator] failed to save migrated workout mode', error);
      });
    }
  }, [mode, modeInitializing, selectMode, user]);

  if (modeInitializing || authInitializing) {
    return <View style={{ flex: 1, backgroundColor: '#050607' }} />;
  }

  return (
    <Stack.Navigator
      initialRouteName={mode === 'timer' ? 'Hourglass' : user ? 'MainTabs' : 'StartMode'}
      screenOptions={{
        headerStyle: { backgroundColor: '#050607' },
        headerTitleStyle: { color: '#FFFFFF' },
        headerTintColor: '#E0E7FF',
        contentStyle: { backgroundColor: '#050607' },
      }}
    >
      <Stack.Group navigationKey={user ? 'authenticated' : 'anonymous'}>
        <Stack.Screen name="StartMode" component={LoginScreen} options={{ headerShown: false }} />
        <Stack.Screen name="Hourglass" component={HourglassScreen} options={{ headerShown: false }} />
        <Stack.Screen name="HourglassHistory" component={HourglassHistoryScreen} options={{ title: '모래시계 기록' }} />
        <Stack.Screen name="HourglassRunDetail" component={HourglassRunDetailScreen} options={{ title: '알람 상세' }} />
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
            <Stack.Screen name="ProgramCoach" component={ProgramCoachScreen} options={{ title: 'AI 운동 도우미' }} />
            <Stack.Screen
              name="ProfileSettings"
              component={ProfileSettingsScreen}
              options={{ title: '프로필 관리' }}
            />
            <Stack.Screen
              name="AccessibilitySettings"
              component={AccessibilitySettingsScreen}
              options={{ title: '접근성 설정' }}
            />
          </>
        ) : null}
      </Stack.Group>
    </Stack.Navigator>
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
  const buildAuthor = typeof extra.buildAuthor === 'string' ? extra.buildAuthor : 'Giho';
  const buildDate = typeof extra.buildDate === 'string' ? extra.buildDate : undefined;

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
          <StartModeProvider>
          <ProfileProvider>
            <AccessibilityProvider>
              <PremiumProvider>
                <ProgramProvider>
                  <ProgramSharingProvider>
                    <WorkoutLogProvider>
                      <RootSafeAreaView edges={['bottom']} style={{ flex: 1, backgroundColor: '#050607' }}>
                        <NavigationContainer theme={navigationTheme}>
                          <StatusBar style="light" backgroundColor="#050607" translucent={false} />
                          <RootNavigator />
                        </NavigationContainer>
                      </RootSafeAreaView>
                    </WorkoutLogProvider>
                  </ProgramSharingProvider>
                </ProgramProvider>
              </PremiumProvider>
            </AccessibilityProvider>
          </ProfileProvider>
          </StartModeProvider>
        </AuthProviderComponent>
        <BuildSeal
          version={currentVersion}
          author={buildAuthor}
          buildDate={buildDate}
          position="left"
          bottom={12}
        />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
