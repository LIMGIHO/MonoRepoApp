export type AppTabParamList = {
  Home: undefined;
  History: undefined;
  Analysis: undefined;
  Community: undefined;
};

export type RootStackParamList = {
  Login: undefined;
  MainTabs: undefined;
  ProgramEditor: {
    programId?: string;
  };
  ProfileSettings: undefined;
  AccessibilitySettings: undefined;
  WorkoutLog: {
    programId?: string;
    dayId?: string;
    date?: string;
    autoStart?: boolean;
  };
};
