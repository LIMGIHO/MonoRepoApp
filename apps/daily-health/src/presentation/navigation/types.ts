import type { NavigatorScreenParams } from '@react-navigation/native';

export type HomeStackParamList = {
  ProgramListHome: undefined;
};

export type HistoryStackParamList = {
  RecordHistory: undefined;
  WorkoutLog: {
    programId?: string;
    dayId?: string;
    date?: string;
    autoStart?: boolean;
  };
};

export type WorkoutStackParamList = {
  WorkoutLog: {
    programId?: string;
    dayId?: string;
    date?: string;
    autoStart?: boolean;
  };
};

export type AppTabParamList = {
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Calendar: NavigatorScreenParams<HistoryStackParamList> | undefined;
  Workout: NavigatorScreenParams<WorkoutStackParamList> | undefined;
  Analysis: undefined;
  Community: undefined;
};

export type RootStackParamList = {
  StartMode: undefined;
  Hourglass: undefined;
  HourglassHistory: undefined;
  HourglassRunDetail: {
    runId: string;
  };
  Login: undefined;
  MainTabs: undefined;
  ProgramEditor: {
    programId?: string;
  };
  ProgramCoach: undefined;
  ProfileSettings: undefined;
  AccessibilitySettings: undefined;
  WorkoutLog: {
    programId?: string;
    dayId?: string;
    date?: string;
    autoStart?: boolean;
  };
};
