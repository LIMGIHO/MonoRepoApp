import React from 'react';
import { View, StyleSheet, useColorScheme } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';

import Colors from '@shared/constants/Colors';
import { useAuthStore } from '@application/store';
import { LoadingSpinner } from '@interfaces/components';
import { HomeScreen, QuizScreen, RewardScreen, SettingsScreen, LoginScreen } from '@interfaces/screens';

type RootStackParamList = {
  Login: undefined;
  MainTabs: undefined;
};

type MainTabParamList = {
  Home: undefined;
  Quiz: undefined;
  Reward: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

type TabIconProps = {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
};

const TabBarIcon: React.FC<TabIconProps> = ({ name, color }) => (
  <FontAwesome size={22} style={styles.tabIcon} name={name} color={color} />
);

function MainTabNavigator() {
  const colorScheme = useColorScheme();
  const colors = Colors[colorScheme ?? 'light'];

  return (
    <Tab.Navigator
      initialRouteName="Home"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.tint,
        tabBarInactiveTintColor: colors.tabIconDefault,
        tabBarStyle: {
          backgroundColor: colors.background,
        },
      }}
    >
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          title: '홈',
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
        }}
      />
      <Tab.Screen
        name="Quiz"
        component={QuizScreen}
        options={{
          title: '시험',
          tabBarIcon: ({ color }) => <TabBarIcon name="edit" color={color} />,
        }}
      />
      <Tab.Screen
        name="Reward"
        component={RewardScreen}
        options={{
          title: '보상',
          tabBarIcon: ({ color }) => <TabBarIcon name="gift" color={color} />,
          tabBarButton: () => null,
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: '설정',
          tabBarIcon: ({ color }) => <TabBarIcon name="gear" color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { isAuthenticated, isLoading } = useAuthStore();

  if (isLoading) {
    return (
      <View style={styles.loaderContainer}>
        <LoadingSpinner text="계정을 확인하는 중..." />
      </View>
    );
  }

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {isAuthenticated ? (
        <Stack.Screen name="MainTabs" component={MainTabNavigator} />
      ) : (
        <Stack.Screen name="Login" component={LoginScreen} />
      )}
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  loaderContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabIcon: {
    marginBottom: -3,
  },
});
