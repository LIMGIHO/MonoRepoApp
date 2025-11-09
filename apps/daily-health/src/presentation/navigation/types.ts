export type RootStackParamList = {
  Login: undefined;
  Programs: undefined;
  ProgramEditor: {
    programId?: string;
  };
  ProfileSettings: undefined;
  AccessibilitySettings: undefined;
  WorkoutLog: {
    programId?: string;
    dayId?: string;
    date?: string;
  };
};
